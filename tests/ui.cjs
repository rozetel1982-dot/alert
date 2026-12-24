const {chromium}=require("playwright");
(async()=>{const b=await chromium.launch(),p=await b.newPage();const errs=[];p.on("pageerror",e=>errs.push(e.message));p.on("console",m=>{if(m.type()==="error"&&!/401|favicon/.test(m.text()))errs.push("c:"+m.text())});
 const ok=(c,n)=>{console.log(c?"pass":"FAIL",n);if(!c)process.exitCode=1};
 await p.goto("http://localhost:8899/");await p.waitForURL(/login\.html/,{timeout:8000});ok(true,"redirects to login when signed out");
 await p.fill("#u","saren");await p.fill("#p","bad");await p.click("button");await p.waitForSelector("#e:not(:empty)");ok(/Wrong/.test(await p.textContent("#e")),"wrong password message");
 await p.fill("#p","pw1");await p.click("button");await p.waitForURL("http://localhost:8899/",{timeout:8000});
 await p.waitForFunction(()=>/Shared storage is on/.test(document.getElementById("sync").textContent),null,{timeout:10000});ok(true,"app loads with shared storage on");
 // add an agent via API as the app would, then see it
 const r=await p.evaluate(async()=>{const db=await window.claude.use("db");await db.doc("agents/a1").set({id:"a1",n:"Pheap Sony",pv:"Kandal",ph:"012345678",lv:1});return 1});
 await p.waitForFunction(()=>document.body.innerText.includes("Pheap Sony"),null,{timeout:10000});ok(true,"agent saved through API and shown");
 await p.reload();await p.waitForFunction(()=>document.body.innerText.includes("Pheap Sony"),null,{timeout:10000});ok(true,"agent still there after reload");
 // follow-up task and message dialog
 await p.evaluate(async()=>{const db=await window.claude.use("db");await db.doc("tasks/t1").set({id:"t1",who:"agent:a1",wn:"Pheap Sony",type:"call",title:"Ask for candidates",due:"2020-01-01T09:00",status:"open",by:"Saren"})});
 await p.click("#fuBtn");await p.waitForSelector("[data-m='t1']",{timeout:10000});
 // all tab may be needed
 await p.click("[data-m='t1']");await p.waitForSelector("#dlgM[open]");
 await p.waitForFunction(()=>document.getElementById("mBot").textContent.length>0);
 ok(/Not connected/.test(await p.textContent("#mBot")),"shows not connected");
 ok(await p.isDisabled("#mNow"),"send now disabled until connected");
 await p.click("#mInv");const t=await p.inputValue("#mTxt");ok(/t\.me\/MalcamBot\?start=[a-z0-9]{12}/.test(t),"invitation link made: "+t.slice(-45));
 const code=t.match(/start=([a-z0-9]+)/)[1];
 // simulate the person pressing START
 const st=await p.evaluate(async c=>{const r=await fetch("/api/tg",{method:"POST",headers:{"x-telegram-bot-api-secret-token":"wh"},body:JSON.stringify({message:{chat:{id:555},from:{first_name:"Sony"},text:"/start "+c}})});return r.status},code);ok(st===200,"webhook accepted start");
 await p.waitForFunction(()=>/Connected/.test(document.getElementById("mBot").textContent)||false,null,{timeout:2000}).catch(()=>{});
 await p.click("#mX");await p.waitForTimeout(9500);await p.click("[data-m='t1']");await p.waitForFunction(()=>/Connected/.test(document.getElementById("mBot").textContent),null,{timeout:5000});ok(true,"connected after the next sync");
 await p.click("#mNow");await p.waitForFunction(()=>/Sent through the bot/.test(document.getElementById("mMsg").textContent),null,{timeout:5000});ok(true,"send now works");
 await p.screenshot({path:"/tmp/ui.png"});
 ok(errs.length===0,"no page errors "+JSON.stringify(errs));
 await b.close()})();
