const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('../engine-src/node_modules/playwright');
(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true});
 const base=path.resolve(process.argv[2]||'../engine');
 const errors=[];
 try{
 const p=await b.newPage({viewport:{width:1250,height:832},reducedMotion:'reduce'});
 p.on('pageerror',e=>{errors.push(e.message);console.log(String(e).slice(0,200))});
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,200))});
 await p.context().setOffline(true);
 await p.route('http://127.0.0.1:41836/**',r=>{
   const name=path.basename(new URL(r.request().url()).pathname);
   if(!['example.html','ascii-surface.js','ascii-surface.mjs','scene3d.mjs','scene3d.html','ascii-3d.js','traveler.js','observatory.js'].includes(name))return r.abort();
   return r.fulfill({contentType:name.endsWith('html')?'text/html':'text/javascript',body:fs.readFileSync(path.join(base,name))})
 });
 await p.goto('http://127.0.0.1:41836/example.html');assert.deepEqual(errors,[]);
 await p.locator('canvas').screenshot({path:'../check/pass-example.png'});
 const v=await p.evaluate(async()=>{
  const module=await import('./ascii-surface.mjs'), sceneLib=await import('./scene3d.mjs');
  const get=()=>{const gl=view.getContext('webgl2'), pixels=new Uint8Array(view.width*view.height*4);gl.readPixels(0,0,view.width,view.height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);return pixels};
  const diff=(a,b)=>{let sum=0;for(let i=0;i<a.length;i++)sum+=Math.abs(a[i]-b[i]);return sum/a.length};
  const before=get();
  byId('map').click(); const b=get();byId('moon').click();const c=get();
  byId('moon').click();byId('map').click();const roundTrip=diff(before,get());const same=roundTrip<.01;
  const output=Object.assign(document.createElement('canvas'),{width:640,height:360});
  const engine=module.create(output,{columns:80,cellAspect:1.5,local:0,bloom:0,adaptive:0,chars:'01'});
  const src=Object.assign(document.createElement('canvas'),{width:640,height:360}),ctx=src.getContext('2d');
  ctx.fillStyle='red';ctx.fillRect(0,0,640,180);ctx.fillStyle='blue';ctx.fillRect(0,180,640,180);
  const dims=engine.draw(src);
  const pixels=()=>{const dest=new Uint8Array(640*360*4),gl=output.getContext('webgl2');gl.readPixels(0,0,640,360,gl.RGBA,gl.UNSIGNED_BYTE,dest);if(gl.getError())throw Error('GL error');return dest};
  let holes=0,top=0,bottom=0,bad=0,mid=0; const im=pixels();
  for(let i=0;i<im.length;i+=4){if(!(im[i]||im[i+1]||im[i+2]))holes++;
  if(Math.abs(i-im.length/2)<640*4*12){mid+=im[i]+im[i+2];continue} if(i<im.length/2){bottom+=im[i+2];bad+=im[i]}else{top+=im[i];bad+=im[i+2]}}
  ctx.clearRect(0,0,640,360);engine.set({adaptive:1});engine.draw(src);const black=pixels().every((v,i)=>i%4===3||!v);
  engine.destroy();let closed=false;try{engine.draw(src)}catch{closed=true}
  return {mapped:diff(before,b)>1,night:diff(b,c)>1,same,roundTrip,dims,holes,top,bottom,bad,mid,black,closed,scene:!!sceneLib.Scene3D,gl:view.getContext('webgl2').getError()};
 });
 console.log(v);assert(v.mapped&&v.night&&v.same&&v.scene&&v.holes>12000&&v.top>500000&&v.bottom>500000&&v.bad===0&&v.black&&v.closed&&!v.gl);
 await p.click('#run');await p.waitForFunction(()=>time>.08,null,{timeout:3500});await p.click('#run');
 const paused=await p.evaluate(()=>time);await p.waitForTimeout(100);assert.equal(await p.evaluate(()=>time),paused);
 await p.evaluate(()=>{window.ext=view.getContext('webgl2').getExtension('WEBGL_lose_context');if(window.ext)window.ext.loseContext()});
 if(await p.evaluate(()=>!!window.ext)){
   await p.waitForTimeout(100);
   await p.evaluate(()=>window.ext.restoreContext());
   await p.waitForFunction(()=>!view.getContext('webgl2').isContextLost());
   assert.equal(await p.evaluate(()=>{render();return view.getContext('webgl2').getError()}),0);
 }
 if(fs.existsSync(path.join(base,'scene3d.html'))){
  await p.goto('http://127.0.0.1:41836/scene3d.html');assert.deepEqual(errors,[]);
  await p.locator('canvas').first().screenshot({path:'../check/scene3d-example.png'});
 }
 assert.deepEqual(errors,[]);console.log('Kit offline OK')
 }finally{await b.close()}
})().catch(e=>{console.error(e.message.slice(0,500));process.exitCode=1});
