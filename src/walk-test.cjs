// "Прогулка": WASD, arrows, stopping, planted feet, bounds, camera, aspect ratios.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('../engine-src/node_modules/playwright');
(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true}),base=path.resolve(__dirname,'../engine');
 try{
 const p=await b.newPage({viewport:{width:1200,height:780}}),errors=[];
 p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,200))});
 await p.route('http://127.0.0.1:41836/**',r=>{const f=path.join(base,path.basename(new URL(r.request().url()).pathname));
  return fs.existsSync(f)?r.fulfill({contentType:f.endsWith('html')?'text/html':'text/javascript',body:fs.readFileSync(f)}):r.abort()});
 await p.goto('http://127.0.0.1:41836/scene3d.html');await p.click('#walk');
 const state=()=>p.evaluate(()=>({pos:[...player.position],yaw:player.yaw,pace:player.pace,distance:player.distance,gl:renderer.gl.getError()}));
 const hold=async(key,ms)=>{await p.keyboard.down(key);await p.waitForTimeout(ms);await p.keyboard.up(key)};
 const start=await state();
 await hold('KeyW',900);const w=await state();
 assert(w.pos[2]<start.pos[2]-.5&&Math.abs(w.pos[0]-start.pos[0])<1e-6,'W');assert(w.pace>.8,'pace '+w.pace);
 await p.waitForTimeout(700);const stop=await state();
 assert(Math.abs(stop.pos[2]-w.pos[2])<.12&&stop.pace<.02,'stop '+[stop.pos[2]-w.pos[2],stop.pace]);
 await hold('ArrowDown',500);const s=await state();assert(s.pos[2]>stop.pos[2]+.3,'arrow down');
 assert(Math.abs(Math.abs(s.yaw)-Math.PI)<.25,'must face the way it walks '+s.yaw);
 await hold('KeyD',500);const d=await state();assert(d.pos[0]>s.pos[0]+.3,'D');
 await hold('KeyA',4200);const a=await state();assert(Math.abs(a.pos[0]+1.84)<1e-6,'path edge '+a.pos[0]);
 // Diagonal is not faster.
 await p.evaluate(()=>{player.position=[0,.025,9];player.distance=0});
 const speed=await p.evaluate(()=>{const run=k=>{keys.clear();k.forEach(x=>keys.add(x));player.position=[0,.025,9];for(let i=0;i<20;i++)move(.02);const r=Math.hypot(player.position[0],player.position[2]-9);keys.clear();return r};return [run(['KeyW']),run(['KeyW','KeyD']),run(['KeyW','KeyS'])]});
 assert(Math.abs(speed[0]-speed[1])<1e-9&&speed[2]===0,'speed '+speed);
 // Losing focus releases the keys.
 await p.keyboard.down('KeyW');await p.evaluate(()=>window.dispatchEvent(new Event('blur')));assert.equal(await p.evaluate(()=>keys.size),0);await p.keyboard.up('KeyW');
 // Movement follows the camera.
 const box=await p.locator('canvas').boundingBox();
 await p.mouse.move(box.x+600,box.y+300);await p.mouse.down();await p.mouse.move(box.x+600-262,box.y+300,{steps:8});await p.mouse.up();
 const yaw=await p.evaluate(()=>window.yaw??yaw);assert(Math.abs(yaw-1.572)<.02,'yaw '+yaw);
 await p.evaluate(()=>{player.position=[1,.025,9]});await hold('KeyW',600);const turned=await state();
 assert(turned.pos[0]<.7&&Math.abs(turned.pos[2]-9)<.05,'forward must follow the camera '+turned.pos);
 const zoomed=await p.evaluate(()=>zoom);await p.mouse.wheel(0,-400);await p.waitForTimeout(100);assert(await p.evaluate(()=>zoom)>zoomed);
 // Planted foot: world position of the stance shoe must not slide.
 const slide=await p.evaluate(()=>{
  const shoes=scene.actor.nodes.filter(n=>/shoe/.test(n.id));let worst=0,low=1;const prev={};
  for(let i=0;i<400;i++){const dist=i*.01;scene.actor.pose({position:[0,.025,-dist],distance:dist,pace:1});
   shoes.forEach((n,k)=>{const y=n.position[1]-.072,z=n.position[2]-dist;low=Math.min(low,y);if(y<1e-9&&prev[k]?.y<1e-9)worst=Math.max(worst,Math.abs(z-prev[k].z));prev[k]={y,z}})}
  return [worst,low]});
 console.log('foot slide per 1 cm of travel, m',slide);assert(slide[0]<1e-6&&slide[1]>-1e-9);
 await p.evaluate(()=>{yaw=0;zoom=1});
 for(const [n,width,height] of [['wide',1600,620],['tall',480,900],['square',820,900]]){
  await p.setViewportSize({width,height});await p.waitForTimeout(150);
  const r=await p.evaluate(()=>[canvas.width,canvas.height,document.body.scrollWidth<=innerWidth,renderer.gl.getError()]);assert(r[2]&&!r[3],n+' '+r);
  await p.locator('canvas').screenshot({path:'../check/walk-'+n+'.png'});
 }
 assert.equal((await state()).gl,0);assert.deepEqual(errors,[]);console.log('walk OK');
 }finally{await b.close()}
})().catch(e=>{console.error(String(e.message).slice(0,600));process.exitCode=1});
