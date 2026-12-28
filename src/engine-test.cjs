// Standalone kit: readCells(), a real OffscreenCanvas in a Worker, context loss, atlas after a font change.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('../engine-src/node_modules/playwright');
(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true}),base=path.resolve(__dirname,'../engine');
 try{
 const p=await b.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.route('http://127.0.0.1:41836/**',r=>{
  const name=path.basename(new URL(r.request().url()).pathname);
  if(name==='blank.html')return r.fulfill({contentType:'text/html',body:'<!doctype html><title>t</title>'});
  return r.fulfill({contentType:'text/javascript',body:fs.readFileSync(path.join(base,name))})});
 await p.goto('http://127.0.0.1:41836/blank.html');
 // The same checks run on the page and in a worker.
 const body=`async function check(create,make,ids){
  const report={};
  const fail=(ok,text)=>{if(!ok)throw Error(text)};
  // Four horizontal bands of known color; left half gets a material map of cloth, right half stone.
  const W=640,H=480,src=make(W,H),c=src.getContext('2d',{alpha:false});
  const tint=[[255,40,20],[30,220,60],[40,90,255],[235,235,235]];
  tint.forEach((t,i)=>{c.fillStyle='rgb('+t+')';c.fillRect(0,i*H/4,W,H/4)});
  const map=make(W,H),m=map.getContext('2d',{alpha:false});
  m.fillStyle='rgb('+ids.cloth+',0,0)';m.fillRect(0,0,W/2,H);m.fillStyle='rgb('+ids.stone+',0,0)';m.fillRect(W/2,0,W/2,H);
  const out=make(W,H),s=create(out,{columns:40,chars:'01',variety:0,local:0,bloom:0,weight:50});
  let early=false;try{s.readCells()}catch{early=true}fail(early,'readCells before draw');
  // binary alphabet, no subdivision
  let info=s.draw(src,{adaptive:0}),r=s.readCells();
  fail(info.columns===40&&r.maxColumns===40&&r.rows===info.rows,'grid without subdivision');
  fail(r.alphabet[0]===' '&&[...r.alphabet].sort().join('')===' 01','binary alphabet: '+r.alphabet);
  fail(r.rgba.length===4*r.maxColumns*r.maxRows,'rgba length');
  fail(r.split.every(v=>!v),'split must be off');fail(r.materials.length===r.columns*r.rows,'materials length');
  const used=new Set();
  for(let y=0;y<r.rows;y++)for(let x=0;x<r.columns;x++){
   const k=4*(y*r.columns+x),at=(y+.5)/r.rows*4,band=Math.floor(at);used.add(r.alphabet[r.rgba[k+3]]);
   if(Math.abs(at-Math.round(at))<.2)continue; // band borders
   const v=[...r.rgba.slice(k,k+3)],t=tint[band],top=t.indexOf(Math.max(...t));
   fail(v[top]===Math.max(...v),'top row must come first, row '+y+' '+v);
  }
  fail(used.has('0')||used.has('1'),'no ink');
  // material map
  s.draw(src,{adaptive:0,materials:map});r=s.readCells();
  let wrong=0;for(let y=0;y<r.rows;y++)for(let x=0;x<r.columns;x++)if(Math.abs(x+.5-r.columns/2)>1&&r.materials[y*r.columns+x]!==(x<r.columns/2?ids.cloth:ids.stone))wrong++;
  fail(!wrong,'materials '+wrong);
  // 2x2 subdivision: only where the picture has detail
  c.fillStyle='#777';c.fillRect(0,0,W,H);for(let x=0,i=0;x<W/2;x+=10,i++){c.fillStyle=i%2?'#fff':'#000';c.fillRect(x,0,10,H)}
  info=s.draw(src,{adaptive:.7});r=s.readCells();
  fail(info.maxColumns===2*info.columns&&info.maxRows===2*info.rows,'2x2 grid');
  fail(r.rgba.length===4*r.maxColumns*r.maxRows&&r.split.length===r.columns*r.rows,'2x2 lengths');
  let left=0,right=0,same=0,solid=0;
  for(let y=0;y<r.rows;y++)for(let x=0;x<r.columns;x++){
   const on=r.split[y*r.columns+x];x<r.columns/2-1?left+=on:x>r.columns/2&&(right+=on);
   if(!on){solid++;const g=(i,j)=>r.rgba.slice(4*((2*y+j)*r.maxColumns+2*x+i),4*((2*y+j)*r.maxColumns+2*x+i)+4).join();
    same+=g(0,0)===g(1,0)&&g(0,0)===g(0,1)&&g(0,0)===g(1,1)}
  }
  fail(left>.8*r.rows*(r.columns/2-1)&&right===0,'split position '+[left,right]);
  fail(same===solid,'an unsplit cell must hold one glyph '+[same,solid]);
  report.split=[left,right,solid];
  // Font and alphabet changes rebuild the atlas; returning gives the same pixels.
  const gl=out.getContext('webgl2'),shot=()=>{const a=new Uint8Array(W*H*4);gl.readPixels(0,0,W,H,gl.RGBA,gl.UNSIGNED_BYTE,a);return a};
  const equal=(a,b)=>a.every((v,i)=>v===b[i]);
  const o={chars:'',font:'Consolas',adaptive:.7};
  s.draw(src,o);const a=shot();s.draw(src,{...o,font:'Courier New'});const other=shot();
  s.draw(src,{...o,chars:'#'});fail([...s.readCells().alphabet].sort().join('')===' #','single glyph');
  s.draw(src,o);fail(equal(a,shot()),'atlas is stale after a font change');fail(!equal(a,other),'font has no effect');
  // Context loss and recovery.
  const ext=gl.getExtension('WEBGL_lose_context');
  if(ext){
   const lost=new Promise(ok=>out.addEventListener('webglcontextlost',ok,{once:true}));ext.loseContext();await lost;
   let refused=0;for(const f of [()=>s.draw(src,o),()=>s.readCells()])try{f()}catch{refused++}fail(refused===2,'a lost surface must refuse work');
   await new Promise(ok=>setTimeout(ok,50));
   const back=new Promise(ok=>out.addEventListener('webglcontextrestored',ok,{once:true}));ext.restoreContext();await back;
   s.draw(src,o);fail(equal(a,shot()),'frame differs after recovery');s.readCells();report.recovered=true;
  }
  fail(!gl.getError(),'GL error');s.destroy();report.bytes=a.length;return report;
 }`;
 const page=await p.evaluate(async body=>{
  const {create,materialIds}=await import('./ascii-surface.mjs');
  const make=(width,height)=>Object.assign(document.createElement('canvas'),{width,height});
  return (0,eval)('('+body+')')(create,make,materialIds);
 },body);
 console.log('page',page);assert(page.recovered);
 const worker=await p.evaluate(async body=>{
  const code="import {create,materialIds} from 'http://127.0.0.1:41836/ascii-surface.mjs';"+body+
   ";onmessage=async()=>{try{postMessage({ok:await check(create,(w,h)=>new OffscreenCanvas(w,h),materialIds),dom:typeof document})}catch(e){postMessage({error:String(e.stack||e)})}}";
  const w=new Worker(URL.createObjectURL(new Blob([code],{type:'text/javascript'})),{type:'module'});
  // A canvas handed over from the page has to draw on the page too.
  return new Promise((ok,no)=>{w.onmessage=e=>ok(e.data);w.onerror=e=>no(Error(e.message||'worker'));w.postMessage(0)});
 },body);
 console.log('worker',worker);assert(!worker.error,worker.error);assert.equal(worker.dom,'undefined');assert(worker.ok.recovered);
 const visible=await p.evaluate(async()=>{
  const el=Object.assign(document.createElement('canvas'),{width:320,height:200});document.body.append(el);
  const off=el.transferControlToOffscreen();
  const code="import {create} from 'http://127.0.0.1:41836/ascii-surface.mjs';onmessage=e=>{const s=create(e.data,{columns:40}),c=new OffscreenCanvas(320,200),x=c.getContext('2d');x.fillStyle='#fa4';x.fillRect(0,0,320,200);s.draw(c);requestAnimationFrame(()=>requestAnimationFrame(()=>postMessage(s.readCells().rgba.length)))}";
  const w=new Worker(URL.createObjectURL(new Blob([code],{type:'text/javascript'})),{type:'module'});
  const n=await new Promise((ok,no)=>{w.onmessage=e=>ok(e.data);w.onerror=e=>no(Error(e.message));w.postMessage(off,[off])});
  await new Promise(ok=>setTimeout(ok,150));
  const c=Object.assign(document.createElement('canvas'),{width:320,height:200}),x=c.getContext('2d');x.drawImage(el,0,0);
  const a=x.getImageData(0,0,320,200).data;let lit=0;for(let i=0;i<a.length;i+=4)lit+=a[i]>90;return [n,lit];
 });
 console.log('transferred canvas',visible);assert(visible[1]>2000);
 assert.deepEqual(errors,[]);console.log('engine OK');
 }finally{await b.close()}
})().catch(e=>{console.error(String(e.message).slice(0,900));process.exitCode=1});
