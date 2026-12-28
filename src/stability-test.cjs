// Slow pan, noise, thin lines, rewind and input change on the moving-picture path. Counts what the eye sees as flicker.
const {run,assert}=require('./studio-test.cjs');
run(async p=>{
 const r=await p.evaluate(()=>{
  const W=960,H=600,src=make(W,H),x=src.getContext('2d',{alpha:false,willReadFrequently:true}),big=make(W+400,H),b=big.getContext('2d',{alpha:false});
  let seed=7;const rnd=()=>(seed=seed*16807%2147483647)/2147483647;
  const sky=b.createLinearGradient(0,0,0,H);sky.addColorStop(0,'#1c2f52');sky.addColorStop(1,'#d9a878');b.fillStyle=sky;b.fillRect(0,0,W+400,H);
  for(let i=0;i<60;i++){b.fillStyle='hsl('+rnd()*360+' 40% '+(15+rnd()*60)+'%)';b.beginPath();b.ellipse(rnd()*(W+400),180+rnd()*400,20+rnd()*70,12+rnd()*50,rnd()*3,0,7);b.fill()}
  b.strokeStyle='#f4f1e4';for(let i=0;i<9;i++){b.lineWidth=1+i*.4;b.beginPath();b.moveTo(i*150,0);b.lineTo(i*150+190,H);b.stroke()}
  const noise=Array.from({length:4},()=>{const c=make(W,H),n=c.getContext('2d'),d=n.createImageData(W,H);for(let i=0;i<d.data.length;i+=4){const v=rnd()*255;d.data[i]=d.data[i+1]=d.data[i+2]=v;d.data[i+3]=9}n.putImageData(d,0,0);return c});
  kind='file';resize(W,H); // the default scene would ignore the frames given here
  const style={...current,finish:1,detail:60,adaptive:64,base:0,cut:0};
  const px=new Uint8Array(W*H*4);
  const surfaceDraw=(n,dx,k,stability,id,grain=true)=>{
   x.drawImage(big,-dx,0);if(grain)x.drawImage(noise[k%4],0,0);
   input(n/30,x.getImageData(0,0,W,H),null,rot,false);font(style);
   const cols=130,rows=54;
   surface.draw({w:W,h:H,grid:[cols,rows],scale:2,frame,cells,letters,descriptors,inkLayer,glyphs:glyphList,focusTexture,faceTexture,tagged:0,wind:0,water:0,structure:.76,relief:.46,night:0,adaptive:.64,glow:.5,bloom:0,gain:1,palette:0,saturation:1,exposure:1,shadows:.1,contrast:1,noiseCut:.004,edges:.7,variety:.45,invert:0,isStill:0,focus:0,features:0,highlights:0,localContrast:.4,boost:0,portrait:0,bgLevel:1,softness:0,feather:0,threshold:.5,time:0,stamp:n/30,stability,historyId:id});
   const read=(tex,w,h)=>{const a=new Uint8Array(w*h*4);g.bindFramebuffer(g.FRAMEBUFFER,tex.fbo);g.readPixels(0,0,w,h,g.RGBA,g.UNSIGNED_BYTE,a);g.bindFramebuffer(g.FRAMEBUFFER,null);return a};
   return {c:read(cells,cols*2,rows*2),l:read(surface.layout,cols,rows)};
  };
  const flips=(a,b)=>{let glyph=0,split=0;for(let i=3;i<a.c.length;i+=4)glyph+=a.c[i]!==b.c[i];for(let i=0;i<a.l.length;i+=4)split+=a.l[i]!==b.l[i];return [glyph/(a.c.length/4)*100,split/(a.l.length/4)*100]};
  const series=(speed,stability)=>{surface.reset();let prev,g=0,s=0;const N=24;for(let n=0;n<=N;n++){const f=surfaceDraw(n,n*speed,n,stability,'pan');if(prev){const d=flips(prev,f);g+=d[0]/N;s+=d[1]/N}prev=f}return [+g.toFixed(2),+s.toFixed(2)]};
  const out={still:[series(0,0),series(0,.76)],pan:[series(.35,0),series(.35,.76)],fast:[series(4,0),series(4,.76)]};
  // Rewind, a jump and another input must equal a clean draw: nothing may be left over.
  const same=(a,b)=>flips(a,b)[0]===0&&a.c.every((v,i)=>v===b.c[i]);
  surface.reset();const clean=surfaceDraw(3,90,0,.76,'a');
  surface.reset();for(let n=0;n<8;n++)surfaceDraw(20+n,n*5,n,.76,'a');out.rewind=same(clean,surfaceDraw(3,90,0,.76,'a'));
  surface.reset();for(let n=0;n<8;n++)surfaceDraw(n*.1,n*5,n,.76,'a');out.seek=same(clean,surfaceDraw(30,90,0,.76,'a'));
  surface.reset();for(let n=0;n<8;n++)surfaceDraw(n*.1,n*5,n,.76,'a');out.input=same(clean,surfaceDraw(.9,90,0,.76,'b'));
  // Hard cut inside one stream: share of cells whose color is not the new picture.
  surface.reset();for(let n=0;n<6;n++)surfaceDraw(n,0,n,.76,'a');const cut=surfaceDraw(6,300,0,.76,'a');surface.reset();const fresh=surfaceDraw(6,300,0,.76,'a');
  let wrong=0;for(let i=0;i<cut.c.length;i+=4)wrong+=Math.max(Math.abs(cut.c[i]-fresh.c[i]),Math.abs(cut.c[i+1]-fresh.c[i+1]),Math.abs(cut.c[i+2]-fresh.c[i+2]))>40;
  out.cut=+(wrong/cut.c.length*400).toFixed(2);out.gl=g.getError();return out;
 });
 console.log(JSON.stringify(r));
 assert(r.rewind&&r.seek&&r.input,'history survived a jump');assert.equal(r.gl,0);assert(r.cut<2,'trails after a cut '+r.cut);
 assert(r.still[1][0]<1&&r.still[1][1]<.3,'flicker on a still shot');
 assert(r.pan[1][0]<r.pan[0][0]*.6,'slow pan is not stabilized');
}).catch(e=>{console.error(String(e.message).slice(0,600));process.exitCode=1});
