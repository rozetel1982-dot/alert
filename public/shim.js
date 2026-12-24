/* Makes the app's storage calls work against this site's own API (team login, Netlify storage). */
(function () {
  window.__HOSTED = true;
  var POLL = 8000;
  function api(path, opt) {
    return fetch(path, Object.assign({ credentials: "same-origin" }, opt)).then(function (r) {
      if (r.status === 401) { location.href = "/login.html"; throw new Error("login"); }
      return r;
    });
  }
  var cols = {};
  function colState(name) {
    if (cols[name]) return cols[name];
    var c = cols[name] = { name: name, etag: null, subs: [], docs: null, timer: null, first: true };
    c.pull = function () {
      var h = c.etag ? { "if-none-match": c.etag } : {};
      return api("/api/db?col=" + encodeURIComponent(name), { headers: h, cache: "no-store" }).then(function (r) {
        if (r.status === 304) return;
        if (!r.ok) throw new Error("db " + r.status);
        c.etag = r.headers.get("etag");
        return r.json().then(function (j) { c.docs = j.docs; c.first = false; c.subs.forEach(function (s) { s.ok(snap(c)); }); });
      }).catch(function (e) { if (c.first) { c.first = false; c.subs.forEach(function (s) { s.err(e); }); } });
    };
    return c;
  }
  function snap(c) { return { docs: (c.docs || []).map(function (d) { return { id: d.id, data: function () { var o = {}; for (var k in d) o[k] = d[k]; return o; } }; }) }; }
  var db = {
    collection: function (name) {
      return { onSnapshot: function (ok, err) {
        var c = colState(name), s = { ok: ok, err: err || function () {} };
        c.subs.push(s);
        if (c.docs) setTimeout(function () { ok(snap(c)); }, 0); else if (c.subs.length === 1) c.pull();
        if (!c.timer) c.timer = setInterval(function () { if (!document.hidden) c.pull(); }, POLL);
        return function () { c.subs = c.subs.filter(function (x) { return x !== s; }); };
      } };
    },
    doc: function (path) {
      var p = path.split("/"), col = p[0], id = p.slice(1).join("/");
      var after = function (r) { if (!r.ok) throw new Error("save " + r.status); colState(col).etag = null; return colState(col).pull(); };
      return {
        set: function (data) { return api("/api/db", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ col: col, id: id, data: data }) }).then(after); },
        delete: function () { return api("/api/db?col=" + encodeURIComponent(col) + "&id=" + encodeURIComponent(id), { method: "DELETE" }).then(after); }
      };
    }
  };
  var assets = {
    upload: function (blob) { return api("/api/asset", { method: "POST", headers: { "content-type": blob.type || "image/jpeg" }, body: blob }).then(function (r) { if (!r.ok) throw new Error("upload"); return r.json(); }); },
    delete: function (id) { return api("/api/asset/" + id, { method: "DELETE" }).then(function () { return true; }); }
  };
  /* Reads ID card photos on the server. Gives back the card details, or null if it is not an ID card. */
  var idscan = {
    maxCount: 2,
    read: function (blobs) {
      var f = new FormData();
      blobs.forEach(function (b, i) { f.append("photo", b, "id-" + i + ".jpg"); });
      return api("/api/scan-id", { method: "POST", body: f }).then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (j) {
          if (r.ok) return j.card;
          var e = new Error("scan " + r.status); e.code = r.status === 429 ? "rate_limited" : j.code; throw e;
        });
      });
    }
  };
  var downloads = {
    save: function (o) {
      var b = o.data instanceof Blob ? o.data : new Blob([o.data]), a = document.createElement("a");
      a.href = URL.createObjectURL(b); a.download = o.filename; document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000); return Promise.resolve();
    }
  };
  window.claude = { use: function (n) { return Promise.resolve(n === "db" ? db : n === "assets" ? assets : n === "idscan" ? idscan : n === "downloads" ? downloads : null); } };
})();
