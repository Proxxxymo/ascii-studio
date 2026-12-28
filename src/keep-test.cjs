// Settings survive a scene switch, another file and a page reload.
const {run,assert}=require('./studio-test.cjs');
run(async(p,snap,load)=>{
 const get=()=>p.evaluate(()=>({...current})),open=id=>p.evaluate(v=>{$('scene').value=v;$('scene').onchange()},id);
 const set=(k,v)=>p.evaluate(([k,v])=>{$(k).value=v;$(k).oninput()},[k,v]);
 const photo=async(name,shade)=>{
  const url=await p.evaluate(shade=>{const c=make(320,240),x=c.getContext('2d'),q=x.createLinearGradient(0,0,320,240);q.addColorStop(0,'#000');q.addColorStop(1,shade);x.fillStyle=q;x.fillRect(0,0,320,240);return c.toDataURL()},shade);
  await load({name,mimeType:'image/png',buffer:Buffer.from(url.split(',')[1],'base64')})};
 const plain=await get();
 await open('astrolabe');const astro=await get();await set('fog',11);
 await open('harbor');assert.deepEqual(await get(),plain,'settings leaked to another scene');
 await open('astrolabe');assert.deepEqual(await get(),{...astro,fog:11});
 await photo('a.png','#456');const fresh=await get();assert.equal(fresh.focus,0);
 const own=fresh.exposure;await set('glow',81);await set('exposure',own-7);await set('detail',60);await p.evaluate(()=>{current.focus=1});
 await photo('b.png','#fff');let r=await get();const plainB=await p.evaluate(()=>defaults());
 assert.equal(r.glow,81,'own setting must stay for the next photo');assert.equal(r.detail,60);assert.equal(r.focus,0,'a mask must not move to another photo');
 for(const k of ['exposure','contrast','shadows'])assert.equal(r[k],plainB[k],k+' belongs to another photo');
 assert.notEqual(plainB.exposure,own,'every photo is measured on its own');
 await photo('a.png','#456');
 await open('astrolabe');await p.waitForTimeout(350);
 await p.reload();r=await p.evaluate(()=>[kind,{...current},g.getError()]);
 assert.equal(r[0],'astrolabe');assert.deepEqual(r[1],{...astro,fog:11});
 await p.click('#reset');assert.deepEqual(await get(),astro,'reset returns the defaults');
 await p.waitForTimeout(350);await p.reload();assert.deepEqual(await get(),astro);
 for(const bad of ['{','[]','{"harbor":5,"scene":"x"}','{"astrolabe":{"mode":9,"style":{}},"scene":"astrolabe"}','{"astrolabe":{"mode":1,"style":{"fog":1e9}},"scene":"astrolabe"}']){
  await p.evaluate(b=>{keptKey='';localStorage.setItem(STORE,b)},bad);await p.reload();
  r=await p.evaluate(()=>[Object.keys(settingNames).every(k=>current[k]>=0&&current[k]<=100),g.getError()]);assert.deepEqual(r,[true,0],bad)}
 console.log('keep OK');
}).catch(e=>{console.error(String(e.message).slice(0,900));process.exitCode=1});
