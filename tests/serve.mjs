/* local stand-in for Netlify, used only for testing.
   NETLIFY_LOGIN=1 acts like a private project with no TEAM_USERS. PORT changes the port. */
import http from "node:http";import fs from "node:fs";import path from "node:path";
globalThis.__TEST_STORE__=(await import("./memstore.mjs")).default();
Object.assign(process.env,{SESSION_SECRET:"s",TEAM_USERS:"saren:pw1",TELEGRAM_BOT_TOKEN:"T",TELEGRAM_WEBHOOK_SECRET:"wh",STAFF_CHAT_IDS:"900"});
const PORT=+process.env.PORT||8899,ctx={};if(process.env.NETLIFY_LOGIN){process.env.TEAM_USERS="";process.env.TELEGRAM_BOT_TOKEN="";ctx.user={id:"u1",email:"owner@example.com"}}
globalThis.fetch=async()=>({json:async()=>({ok:true,result:{username:"MalcamBot",message_id:1}})});
const F=["login","logout","me","db","asset","config","tgsend","tg"];const H={};for(const f of F)H[f]=(await import(`../netlify/functions/${f}.mjs`)).default;
const route=p=>p==="/api/login"?"login":p==="/api/logout"?"logout":p==="/api/me"?"me":p==="/api/db"?"db":p==="/api/config"?"config":p==="/api/tgsend"?"tgsend":p==="/api/tg"?"tg":(p.startsWith("/api/asset")||p.startsWith("/_blob/"))?"asset":null;
http.createServer(async(q,s)=>{const u=new URL(q.url,"http://localhost:8899");const r=route(u.pathname);
 if(r){const chunks=[];for await(const c of q)chunks.push(c);const body=Buffer.concat(chunks);
  const res=await H[r](new Request(u,{method:q.method,headers:q.headers,body:["GET","HEAD"].includes(q.method)?undefined:body}),ctx);
  const h={};res.headers.forEach((v,k)=>h[k]=v);s.writeHead(res.status,h);s.end(Buffer.from(await res.arrayBuffer()));return}
 let f=path.join("public",u.pathname==="/"?"index.html":u.pathname);if(!fs.existsSync(f)){s.writeHead(404);s.end();return}
 s.writeHead(200,{"content-type":f.endsWith(".js")?"text/javascript":"text/html"});s.end(fs.readFileSync(f))}).listen(PORT);
