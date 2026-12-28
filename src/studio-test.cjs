const fs=require('fs'),{chromium}=require('../engine-src/node_modules/playwright');
const assert=require('node:assert/strict');
fs.mkdirSync(__dirname+'/../check',{recursive:true});
async function run(fn,size={width:1390,height:940},version='../ASCII Studio.html'){
 const b=await chromium.launch({channel:'chrome',headless:true,args:(process.env.CHROME_ARGS||'').split(' ').filter(Boolean)});
 const errors=[];
 try{
 const p=await b.newPage({viewport:size});
 p.on('pageerror',e=>{errors.push(e.message);console.log(e.message.slice(0,1200))});
 p.on('console',m=>{if(['warning','error'].includes(m.type()))console.log(m.text().slice(0,240))});
 await p.route('http://127.0.0.1:41836/',r=>r.fulfill({contentType:'text/html',body:fs.readFileSync(version)}));
 await p.context().setOffline(true);await p.goto('http://127.0.0.1:41836/');
 assert(!errors.length,'App did not load');
 const snapshot=async(name,scale=1024,options={})=>{
 let out=await p.evaluate(({scale,options})=>{
   if(options.time!==undefined)time=options.time;
   if(options.settings)Object.assign(current,options.settings);
   if(options.time!==undefined||options.settings){sync();draw()}
   const w=Math.min(canvas.width,scale),h=Math.round(w*canvas.height/canvas.width),el=make(w,h);
   const ctx=el.getContext('2d');ctx.imageSmoothingQuality='high';if(isPhoto())displayFrame(el,w);else ctx.drawImage(canvas,0,0,w,h);
   const pixels=ctx.getImageData(0,0,w,h).data;
   let sum=0,light=0,dark=0;
   for(let i=0;i<pixels.length;i+=4){const y=.26*pixels[i]+.61*pixels[i+1]+.13*pixels[i+2];sum+=y;light+=y>155;dark+=y<3}
   return {src:el.toDataURL(),metrics:[gridSize,Math.round(sum/(w*h)*10)/10,Math.round(light/(w*h)*1000)/10,Math.round(dark/(w*h)*1000)/10,g.getError()]};
 },{scale,options});console.log(name,out.metrics);assert.equal(out.metrics.at(-1),0);
 fs.writeFileSync('../check/'+name+'.png',Buffer.from(out.src.split(',')[1],'base64'))
 };
 const load=async file=>{await p.setInputFiles('#file',file);await p.waitForFunction(()=>media&&!loading&&!focusBusy&&(media?.naturalWidth||media?.readyState>=2&&!media.seeking));};
 const download=async(id,path)=>{let r=p.waitForEvent('download',{timeout:240000});await p.click('#'+id);let d=await r;await d.saveAs('../check/'+path);console.log(path,fs.statSync('../check/'+path).size)};
 await fn(p,snapshot,load,download);
 assert(!errors.length,'Page error');
 }finally{await b.close()}
}
module.exports={run,assert};
if(require.main===module)run(async(p,snap,load)=>{
 console.log(await p.evaluate(()=>{let dbg=g.getExtension('WEBGL_debug_renderer_info');return [g.getParameter(dbg.UNMASKED_RENDERER_WEBGL),kind,gridSize,g.getError()]}));
 await snap('six-start');await p.screenshot({path:'../check/six-ui.png'});
 const {dog,wood,portrait}=require('./control-photos.cjs'),pairs=Object.entries({dog,wood,portrait});
 for(const [id,path] of pairs){
  await load(path);await p.click('#enhance');await snap('six-'+id,760);
  await snap('night-'+id,760,{settings:{finish:2}});
  await snap('classic-'+id,760,{settings:{finish:0}});
 }
});
