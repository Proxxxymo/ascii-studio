// GPU-bound frame time: draw, then force completion with a one pixel read.
const {run,assert}=require('./studio-test.cjs');
run(async(p,snap,load)=>{
 console.log(await p.evaluate(()=>g.getParameter(g.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)));
 const measure=(name)=>p.evaluate(async name=>{
  const px=new Uint8Array(4),list=[];
  for(let i=0;i<70;i++){
   const at=performance.now();if(media){input(i/30,media,null,rot,false);render(current)}else{time=2+i/30;draw()}
   g.readPixels(0,0,1,1,g.RGBA,g.UNSIGNED_BYTE,px);if(i>9)list.push(performance.now()-at);
   if(i%10===0)await new Promise(ok=>setTimeout(ok,0));
  }
  list.sort((a,b)=>a-b);const q=x=>+list[Math.floor(x*(list.length-1))].toFixed(2);
  return [name,canvas.width+'x'+canvas.height,'median ms',q(.5),'p95',q(.95),'fps',Math.round(1000/q(.5))].join(' ');
 },name);
 for(const s of ['harbor','astrolabe','cosmos','knot']){await p.selectOption('#scene',s);console.log(await measure(s))}
 await load('test-clip.mp4');console.log(await measure('video'));
 await load(require('./control-photos.cjs').wood);await p.click('#enhance');console.log(await measure('photo'));
});
