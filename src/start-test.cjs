// The first start: a message while the graphics card prepares, nothing left of it afterwards, and a readable failure.
const {chromium}=require('../engine-src/node_modules/playwright'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const page=fs.readFileSync('../ASCII Studio.html','utf8'),url='http://127.0.0.1:41836/';
(async()=>{const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ascii-start-'));
 const open=async(init,html=page)=>{const c=await chromium.launchPersistentContext(dir,{channel:'chrome',headless:true,viewport:{width:1280,height:800}}),p=await c.newPage(),errors=[];
  p.on('pageerror',e=>errors.push(e.message));await p.route(url,r=>r.fulfill({contentType:'text/html',body:html}));
  await p.addInitScript(()=>{window.first='';new PerformanceObserver(()=>{window.first||=document.getElementById('notice')?.textContent||''}).observe({type:'paint',buffered:true});
   addEventListener('DOMContentLoaded',()=>{window.started=performance.now()})});
  if(init)await p.addInitScript(init);await p.goto(url);await p.waitForFunction(()=>window.started);return {c,p,errors}};
 try{for(const name of ['first','second']){const {c,p,errors}=await open();const r=await p.evaluate(()=>({ms:Math.round(started),looks:document.querySelectorAll('#looks button').length,left:document.getElementById('notice').textContent,error:g.getError()}));
   console.log(name,JSON.stringify(r));assert.equal(errors.length,0);assert(r.looks>4);assert.equal(r.left,'');assert.equal(r.error,0);await c.close()}
  let s=await open(()=>{const get=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(t,...a){return t==='webgl2'?null:get.call(this,t,...a)}});
  assert.match(await s.p.textContent('#notice'),/WebGL 2/);await s.c.close();
  s=await open(null,page.replace('const $ = (id) =>',()=>"throw Error('проба');const $ = (id) =>"));assert.match(await s.p.textContent('#notice'),/не запустилась.*проба/);await s.c.close();
  assert(page.indexOf('Запускаю.')<page.indexOf('<script>'),'the message must come before the code');console.log('start OK');
 }finally{fs.rmSync(dir,{recursive:true,force:true,maxRetries:5})}
})().catch(e=>{console.error(String(e.message).slice(0,900));process.exitCode=1});
