import assert from "node:assert/strict";
/* in-memory stand-in for Netlify Blobs */
class Mem { constructor(){this.m=new Map();this.n=0}
 async getWithMetadata(k,o){const r=this.m.get(k);if(!r)return null;return{data:o&&o.type==="json"?JSON.parse(r.v):o&&o.type==="arrayBuffer"?r.v:r.v,etag:r.etag,metadata:r.md||{}}}
 async get(k,o){const r=this.m.get(k);return r?(o&&o.type==="json"?JSON.parse(r.v):r.v):null}
 _put(k,v,opt,md){const cur=this.m.get(k);if(opt&&opt.onlyIfNew&&cur)return{modified:false};if(opt&&opt.onlyIfMatch&&(!cur||cur.etag!==opt.onlyIfMatch))return{modified:false};const etag="e"+(++this.n);this.m.set(k,{v,etag,md});return{modified:true,etag}}
 async setJSON(k,d,o){return this._put(k,JSON.stringify(d),o)}
 async set(k,v,o){return this._put(k,v,null,o&&o.metadata)}
 async delete(k){this.m.delete(k)} }
globalThis.__TEST_STORE__=new Mem();
process.env.SESSION_SECRET="s3cret";process.env.TEAM_USERS="saren:pw1,pheap:pw2";process.env.TELEGRAM_BOT_TOKEN="T";process.env.TELEGRAM_WEBHOOK_SECRET="wh";process.env.STAFF_CHAT_IDS="900,901";process.env.SETUP_KEY="k1";
const sent=[];
globalThis.fetch=async(url,o)=>{const m=/bot[^/]+\/(\w+)/.exec(url);const b=o&&o.body?JSON.parse(o.body):{};sent.push({m:m&&m[1],...b});return{json:async()=>({ok:true,result:{username:"MalcamBot",message_id:1}})}};
const L=await import("../netlify/functions/login.mjs"),D=await import("../netlify/functions/db.mjs"),A=await import("../netlify/functions/asset.mjs"),TG=await import("../netlify/functions/tg.mjs"),R=await import("../netlify/functions/reminders.mjs"),S=await import("../netlify/functions/tgsend.mjs"),C=await import("../netlify/functions/config.mjs"),ME=await import("../netlify/functions/me.mjs"),SU=await import("../netlify/functions/tg-setup.mjs");
const req=(p,o={})=>new Request("https://x.test"+p,o);
let ok=0;const t=async(n,f)=>{try{await f();ok++;console.log("pass",n)}catch(e){console.log("FAIL",n,e.message);process.exitCode=1}};

let cookie="";
await t("login rejects bad password",async()=>{const r=await L.default(req("/api/login",{method:"POST",body:JSON.stringify({user:"saren",pass:"no"})}));assert.equal(r.status,401)});
await t("login works",async()=>{const r=await L.default(req("/api/login",{method:"POST",body:JSON.stringify({user:"Saren",pass:"pw1"})}));assert.equal(r.status,200);cookie=r.headers.get("set-cookie").split(";")[0];assert.match(cookie,/^sid=/)});
const H={cookie};
await t("me needs cookie",async()=>{assert.equal((await ME.default(req("/api/me"))).status,401);const r=await ME.default(req("/api/me",{headers:H}));assert.equal((await r.json()).user,"saren")});
await t("tampered cookie rejected",async()=>{const r=await ME.default(req("/api/me",{headers:{cookie:cookie.slice(0,-3)+"abc"}}));assert.equal(r.status,401)});
await t("db requires login",async()=>{assert.equal((await D.default(req("/api/db?col=agents"))).status,401)});
await t("db put/get/304/delete",async()=>{
 let r=await D.default(req("/api/db",{method:"PUT",headers:H,body:JSON.stringify({col:"agents",id:"a1",data:{n:"Pheap Sony",pv:"Kandal"}})}));assert.equal(r.status,200);
 await D.default(req("/api/db",{method:"PUT",headers:H,body:JSON.stringify({col:"workers",id:"w1",data:{nl:"Worker One"}})}));
 r=await D.default(req("/api/db?col=agents",{headers:H}));const et=r.headers.get("etag");const j=await r.json();assert.equal(j.docs.length,1);assert.equal(j.docs[0].id,"a1");
 r=await D.default(req("/api/db?col=agents",{headers:{...H,"if-none-match":et}}));assert.equal(r.status,304);
 r=await D.default(req("/api/db",{method:"PUT",headers:H,body:JSON.stringify({col:"tgmap",id:"x",data:{a:1}})}));assert.equal(r.status,400);
 r=await D.default(req("/api/db?col=nope",{headers:H}));assert.equal(r.status,400)});
await t("concurrent writes keep every document",async()=>{
 await Promise.all([...Array(12).keys()].map(i=>D.default(req("/api/db",{method:"PUT",headers:H,body:JSON.stringify({col:"tasks",id:"c"+i,data:{who:"agent:a1",title:"x"+i,status:"done",due:"2026-12-01T09:00"}})}))));
 const j=await (await D.default(req("/api/db?col=tasks",{headers:H}))).json();assert.equal(j.docs.length,12)});
await t("asset upload/read/delete and type check",async()=>{
 let r=await A.default(req("/api/asset",{method:"POST",headers:{...H,"content-type":"image/jpeg"},body:new Uint8Array([1,2,3])}));const {id}=await r.json();assert.match(id,/^[0-9a-f]{32}$/);
 r=await A.default(req("/_blob/"+id,{headers:H}));assert.equal(r.status,200);assert.equal(r.headers.get("content-type"),"image/jpeg");
 r=await A.default(req("/api/asset",{method:"POST",headers:{...H,"content-type":"text/html"},body:"<b>"}));assert.equal(r.status,415);
 r=await A.default(req("/api/asset",{method:"POST",body:"x"}));assert.equal(r.status,401);
 await A.default(req("/api/asset/"+id,{method:"DELETE",headers:H}));r=await A.default(req("/_blob/"+id,{headers:H}));assert.equal(r.status,404)});
await t("config returns bot name",async()=>{assert.equal((await (await C.default(req("/api/config",{headers:H}))).json()).bot,"MalcamBot")});
await t("setup needs key",async()=>{assert.equal((await SU.default(req("/api/tg-setup?key=bad"))).status,403);const r=await SU.default(req("/api/tg-setup?key=k1"));assert.equal((await r.json()).bot,"@MalcamBot")});

const hook=(u,secret="wh")=>TG.default(req("/api/tg",{method:"POST",headers:{"x-telegram-bot-api-secret-token":secret},body:JSON.stringify(u)}));
const put=(col,id,data)=>D.default(req("/api/db",{method:"PUT",headers:H,body:JSON.stringify({col,id,data})}));
await t("webhook rejects wrong secret",async()=>{assert.equal((await hook({},"bad")).status,401)});
await put("tglink","CODE12345678",{who:"agent:a1"});
await t("start link connects the person",async()=>{sent.length=0;await hook({message:{chat:{id:555},from:{first_name:"Sony"},text:"/start CODE12345678"}});
 const j=await (await D.default(req("/api/db?col=tgmap",{headers:H}))).json();assert.equal(j.docs[0].chat,555);assert.equal(j.docs[0].who,"agent:a1");assert.ok(sent.some(s=>s.m==="sendMessage"&&s.chat_id===555&&/Welcome/.test(s.text)))});
await t("bad link code is refused",async()=>{sent.length=0;await hook({message:{chat:{id:777},text:"/start WRONG"}});assert.ok(sent.some(s=>/not valid/.test(s.text)));const j=await (await D.default(req("/api/db?col=tgmap",{headers:H}))).json();assert.equal(j.docs.length,1)});
const due=new Date(Date.now()+7*3600e3-3600e3).toISOString().slice(0,16);
await put("tasks","t1",{who:"agent:a1",type:"follow",title:"Ask for candidates",by:"Saren",status:"open",due});
await put("tasks","t2",{who:"agent:zz",type:"call",title:"Not linked",status:"open",due});
await t("reminders send once to connected people only",async()=>{sent.length=0;await R.default();const m=sent.filter(s=>s.m==="sendMessage");assert.equal(m.length,1);assert.equal(m[0].chat_id,555);assert.match(m[0].text,/Pheap Sony/);assert.match(m[0].text,/សួស្តី/);assert.equal(m[0].reply_markup.inline_keyboard.length,2);
 sent.length=0;await R.default();assert.equal(sent.filter(s=>s.m==="sendMessage").length,0)});
await t("stranger cannot press someone else's button",async()=>{sent.length=0;await hook({callback_query:{id:"q",data:"r:t1:d",message:{chat:{id:999},message_id:5}}});
 const j=await (await D.default(req("/api/db?col=tasks",{headers:H}))).json();assert.equal(j.docs.find(x=>x.id==="t1").status,"open")});
await t("help button flags task and alerts staff",async()=>{sent.length=0;await hook({callback_query:{id:"q",data:"r:t1:h",message:{chat:{id:555},message_id:5}}});
 const t1=(await (await D.default(req("/api/db?col=tasks",{headers:H}))).json()).docs.find(x=>x.id==="t1");assert.equal(t1.reply,"help");assert.equal(t1.status,"open");
 const st=sent.filter(s=>s.m==="sendMessage"&&["900","901"].includes(String(s.chat_id)));assert.equal(st.length,2);assert.match(st[0].text,/Needs help: Pheap Sony/)});
await t("free text is saved and forwarded",async()=>{sent.length=0;await hook({message:{chat:{id:555},text:"My phone broke"}});
 const t1=(await (await D.default(req("/api/db?col=tasks",{headers:H}))).json()).docs.find(x=>x.id==="t1");assert.equal(t1.tgMsgs[0].t,"My phone broke");assert.ok(sent.some(s=>String(s.chat_id)==="900"&&/My phone broke/.test(s.text)))});
await t("done button completes the task",async()=>{await hook({callback_query:{id:"q",data:"r:t1:d",message:{chat:{id:555},message_id:5}}});
 const t1=(await (await D.default(req("/api/db?col=tasks",{headers:H}))).json()).docs.find(x=>x.id==="t1");assert.equal(t1.status,"done");assert.equal(t1.outcome,"reached")});
await t("tomorrow button moves due date and re-arms reminder",async()=>{await put("tasks","t3",{who:"agent:a1",type:"call",title:"L",status:"open",due:due,tgSent:"x"});
 await hook({callback_query:{id:"q",data:"r:t3:l",message:{chat:{id:555},message_id:6}}});const t3=(await (await D.default(req("/api/db?col=tasks",{headers:H}))).json()).docs.find(x=>x.id==="t3");assert.equal(t3.due.slice(0,10),new Date(Date.now()+7*3600e3+864e5).toISOString().slice(0,10));assert.equal(t3.tgSent,undefined)});
await t("send-now endpoint",async()=>{await put("tasks","t4",{who:"agent:a1",type:"meet",title:"Meet",status:"open",due:"2027-01-01T09:00"});sent.length=0;
 let r=await (await S.default(req("/api/tgsend",{method:"POST",headers:H,body:JSON.stringify({taskId:"t4"})}))).json();assert.equal(r.ok,true);
 r=await (await S.default(req("/api/tgsend",{method:"POST",headers:H,body:JSON.stringify({taskId:"t2"})}))).json();assert.equal(r.ok,false);assert.match(r.reason,/not connected/)});
const task=async id=>(await (await D.default(req("/api/db?col=tasks",{headers:H}))).json()).docs.find(x=>x.id===id);
await t("a browser with an old copy cannot wipe bot replies",async()=>{await put("tasks","t5",{who:"agent:a1",type:"call",title:"Old copy",status:"open",due});await R.default();
 await put("tasks","t5",{who:"agent:a1",type:"call",title:"Edited",status:"open",due});const x=await task("t5");assert.equal(x.title,"Edited");assert.ok(x.tgSent)});
await t("changing the due time sends a new reminder",async()=>{sent.length=0;await R.default();assert.equal(sent.length,0);await put("tasks","t5",{who:"agent:a1",type:"call",title:"Moved",status:"open",due:due.slice(0,14)+"00"===due?due.slice(0,14)+"01":due.slice(0,14)+"00"});
 await R.default();assert.equal(sent.filter(s=>s.m==="sendMessage").length,1)});
await t("done on a repeating follow-up creates the next one",async()=>{await put("tasks","t6",{who:"agent:a1",type:"call",title:"Weekly",status:"open",due,rep:7});await hook({callback_query:{id:"q",data:"r:t6:d",message:{chat:{id:555},message_id:7}}});await hook({callback_query:{id:"q",data:"r:t6:d",message:{chat:{id:555},message_id:7}}});
 const n=(await (await D.default(req("/api/db?col=tasks",{headers:H}))).json()).docs.filter(x=>x.prev==="t6");assert.equal(n.length,1);assert.equal(n[0].status,"open");assert.equal(n[0].due.slice(0,10),new Date(Date.now()+7*3600e3+7*864e5).toISOString().slice(0,10))});
await t("an invitation code works once",async()=>{await hook({message:{chat:{id:888},from:{first_name:"X"},text:"/start CODE12345678"}});const j=await (await D.default(req("/api/db?col=tgmap",{headers:H}))).json();assert.equal(j.docs.length,1);assert.equal(j.docs[0].chat,555)});
await t("a blocked bot is reported and not retried",async()=>{const f=globalThis.fetch;let n=0;globalThis.fetch=async()=>{n++;return{json:async()=>({ok:false,error_code:403,description:"Forbidden"})}};await put("tasks","t7",{who:"agent:a1",type:"call",title:"B",status:"open",due});await R.default();await R.default();globalThis.fetch=f;assert.equal(n,1);assert.match((await task("t7")).tgErr,/blocked/)});
await t("changing a password signs that person out",async()=>{const o=process.env.TEAM_USERS;process.env.TEAM_USERS="saren:new,pheap:pw2";assert.equal((await ME.default(req("/api/me",{headers:H}))).status,401);process.env.TEAM_USERS=o;assert.equal((await ME.default(req("/api/me",{headers:H}))).status,200)});
await t("sign-in is closed when no team is set",async()=>{const o=process.env.TEAM_USERS;process.env.TEAM_USERS="";assert.equal((await L.default(req("/api/login",{method:"POST",body:JSON.stringify({user:"",pass:""})}))).status,503);process.env.TEAM_USERS=o});
await t("without a team list only a Netlify login gets in",async()=>{const o=process.env.TEAM_USERS;process.env.TEAM_USERS="";const nf={user:{id:"u1",email:"owner@example.com"}};
 assert.equal((await D.default(req("/api/db?col=agents"),{})).status,401);assert.equal((await D.default(req("/api/db?col=agents",{headers:H}),{})).status,401);assert.equal((await A.default(req("/_blob/"+"a".repeat(32)),{})).status,401);
 assert.equal((await D.default(req("/api/db?col=agents"),nf)).status,200);assert.deepEqual(await (await ME.default(req("/api/me"),nf)).json(),{user:"owner@example.com",via:"netlify"});
 process.env.TEAM_USERS=o;assert.equal((await D.default(req("/api/db?col=agents"),nf)).status,401)});
await t("webhook is closed when no bot is set",async()=>{const {TELEGRAM_BOT_TOKEN:a,TELEGRAM_WEBHOOK_SECRET:b}=process.env;process.env.TELEGRAM_BOT_TOKEN=process.env.TELEGRAM_WEBHOOK_SECRET="";assert.equal((await hook({},"")).status,401);Object.assign(process.env,{TELEGRAM_BOT_TOKEN:a,TELEGRAM_WEBHOOK_SECRET:b})});
await t("works without SESSION_SECRET",async()=>{process.env.SESSION_SECRET="";const r=await L.default(req("/api/login",{method:"POST",body:JSON.stringify({user:"pheap",pass:"pw2"})}));const c=r.headers.get("set-cookie").split(";")[0];assert.equal((await (await ME.default(req("/api/me",{headers:{cookie:c}}))).json()).user,"pheap");process.env.SESSION_SECRET="s3cret"});
await t("ID scan checks login and photos, and returns the card",async()=>{const SC=(await import("../netlify/functions/scan-id.mjs")).default,f=globalThis.fetch,E=console.error;process.env.ANTHROPIC_API_KEY="x";console.error=()=>{};
 let body=null,reply={},stop="end_turn",status=200;globalThis.fetch=async(u,o)=>{body=JSON.parse(o.body);return new Response(JSON.stringify(status===200?{type:"message",role:"assistant",stop_reason:stop,content:[{type:"text",text:JSON.stringify(reply)}]}:{type:"error",error:{type:"x",message:"x"}}),{status,headers:{"content-type":"application/json","x-should-retry":"false"}})};
 const scan=(n,type="image/jpeg",h=H)=>{const d=new FormData();for(let i=0;i<n;i++)d.append("photo",new Blob([new Uint8Array([1,2,3])],{type}),"a.jpg");return SC(req("/api/scan-id",{method:"POST",headers:h,body:d}))};
 try{assert.equal((await scan(1,"image/jpeg",{})).status,401);assert.equal((await scan(0)).status,415);assert.equal((await scan(3)).status,415);assert.equal((await scan(1,"text/html")).status,415);assert.equal(body,null);
 reply={is_id_card:true,nl:"SOK DARA",unsure:[]};assert.deepEqual(await (await scan(2)).json(),{card:{nl:"SOK DARA",unsure:[]}});assert.equal(body.messages[0].content.filter(c=>c.type==="image").length,2);
 reply={is_id_card:false};assert.deepEqual(await (await scan(1)).json(),{card:null});
 stop="refusal";assert.equal((await scan(1)).status,502);
 for(const [s,c] of [[429,"rate_limited"],[400,"image_rejected"],[401,"unavailable"],[500,"unavailable"]]){status=s;assert.equal((await (await scan(1)).json()).code,c)}}
 finally{globalThis.fetch=f;console.error=E}});
console.log(ok+" checks passed");
