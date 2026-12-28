// node disk-test.cjs <folder with unpacked archives> [photo] — opens the app and both examples straight from disk, offline.
const {pathToFileURL}=require('node:url'),fs=require('node:fs'),assert=require('node:assert/strict'),{chromium}=require('../engine-src/node_modules/playwright');
(async()=>{const [root,photo]=process.argv.slice(2),b=await chromium.launch({channel:'chrome',headless:true}),errors=[],net=[];
 try{const c=await b.newContext({viewport:{width:1280,height:840}});await c.setOffline(true);const p=await c.newPage();
  p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});p.on('request',r=>{if(/^http/.test(r.url()))net.push(r.url())});
  const open=f=>p.goto(pathToFileURL(root+'/'+f).href);
  for(const f of ['example.html','scene3d.html']){await open('ASCII Studio Engine 6/'+f);await p.waitForTimeout(600);
   const s=await p.locator('canvas').first().screenshot({path:'../check/disk-'+f+'.png'});assert(s.length>60000,f+' looks empty');console.log(f,s.length)}
  await open('ASCII Studio 6/ASCII Studio.html');await p.waitForFunction(()=>gridSize?.[0]>2);
  if(photo){await p.setInputFiles('#file',photo);await p.waitForFunction(()=>media?.naturalWidth&&!loading&&!focusBusy);await p.click('#enhance');
   await p.click('#export');const d=p.waitForEvent('download');await p.click('#png');const f=await (await d).path();assert(fs.statSync(f).size>50000);
   console.log('photo',await p.evaluate(()=>[gridSize,current.focus,g.getError()]),fs.statSync(f).size)}
  await p.selectOption('#scene','astrolabe');await p.evaluate(()=>{$('fog').value=7;$('fog').oninput()});await p.reload();
  assert.deepEqual(await p.evaluate(()=>[kind,current.fog]),['astrolabe',7]);
  await p.click('#export');await p.evaluate(()=>{$('until').value=1;$('res').value='1280';estimate()});const d=p.waitForEvent('download');await p.click('#movie');
  const m=await (await d).path();console.log('movie 1 s',fs.statSync(m).size);assert(fs.statSync(m).size>2e5);
  assert.deepEqual([errors,net],[[],[]]);console.log('from disk OK')
 }finally{await b.close()}})().catch(e=>{console.error(String(e.message).slice(0,600));process.exitCode=1});
