import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { runInNewContext } from "node:vm";
const source=readFileSync(new URL("../api/webhook.ts",import.meta.url),"utf8");
const code=stripTypeScriptTypes(source.slice(source.indexOf("const gameStart ="),source.indexOf("export default async function handler(")));
test("game announcement has no schedule", () => {
 const {crons}=JSON.parse(readFileSync(new URL("../vercel.json",import.meta.url),"utf8"));
 assert.deepEqual(crons.filter(c=>c.path==="/api/webhook?cron=game").map(c=>c.schedule),[]);
});
test("release gate, owner preview, blocked users, photo reuse and duplicate trigger", async()=>{
 const db=new Map(), sent=[], jobs=[];
 let time=Date.parse("2026-12-21T11:00:00Z");
 const env={VERCEL_ENV:"production"};
 const f=runInNewContext(code+"\n({runGameDrop,gamePhoto,startGameDrop})",{
  process:{env},isOwner:id=>id==="11",btn:(text,callback_data)=>({text,callback_data}),waitUntil:p=>jobs.push(p),Date:{parse:Date.parse,now:()=>time},Buffer,Blob,gameCover:"YQ==",OWNER_ID:"11",
  setTimeout:fn=>fn(),toObj:()=>({}),broadcastRecipients:async()=>["22","33","44"],
  redis:async([cmd,k,v,...rest])=>{
   if(cmd==="GET")return db.get(k);
   if(cmd==="SISMEMBER")return k==="users"||v==="33"?1:0;
   if(cmd==="SET"){if(rest.includes("NX")&&db.has(k))return null;db.set(k,v);return "OK"}
   if(cmd==="DEL")db.delete(k);
  },
  tg:async(method,payload,upload)=>{sent.push({method,payload,upload});return {ok:true,result:{photo:[{file_id:"cached"}]}}}
 });
 await f.runGameDrop();assert.equal(sent.length,0);
 time=Date.parse("2026-12-21T12:59:59Z");
 await f.runGameDrop();assert.equal(sent.length,0);
 await f.gamePhoto("11","",true);
 const preview=sent.pop().payload;
 assert.equal(preview.reply_markup.inline_keyboard[1][0].callback_data,"gamelaunch");
 assert.ok(preview.caption.startsWith("🎮 теперь ещё и <b>автор.run</b>!\n\nБеги"));
 time+=1000;
 await f.runGameDrop();await f.startGameDrop("22");
 env.VERCEL_ENV="preview";await f.startGameDrop("11");
 assert.equal(jobs.length,0);assert.equal(db.size,0);assert.equal(sent.length,0);
 env.VERCEL_ENV="production";
 await Promise.all([f.startGameDrop("11"),f.startGameDrop("11")]);
 await Promise.all(jobs);
 assert.equal(await f.startGameDrop("11"),"Рассылка уже завершена");
 assert.equal(sent[0].payload.reply_markup.inline_keyboard.length,1);
 assert.deepEqual(sent.map(r=>r.payload.chat_id),["22","44","11"]);
 assert.equal(sent[0].upload.field,"photo");assert.equal(sent[1].payload.photo,"cached");
 assert.equal(decodeURI(sent[0].payload.reply_markup.inline_keyboard[0][0].url),"https://sndcrft.ru/АВТОР.RUN/");
});
