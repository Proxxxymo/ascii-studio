// A model stands in the night scene, and the whole picture is made of signs chosen by material.
const {run,assert}=require('./studio-test.cjs');
const obj='v -1 0 -1\nv 1 0 -1\nv 1 0 1\nv -1 0 1\nv 0 1.6 0\nf 1 2 3 4\nf 1 5 2\nf 2 5 3\nf 3 5 4\nf 4 5 1\n';
run(async(p,snap)=>{
 await p.evaluate(()=>{
  window.read=(fbo=null)=>{g.bindFramebuffer(g.READ_FRAMEBUFFER,fbo);const a=new Uint8Array(canvas.width*canvas.height*4);g.readPixels(0,0,canvas.width,canvas.height,g.RGBA,g.UNSIGNED_BYTE,a);g.bindFramebuffer(g.READ_FRAMEBUFFER,null);return a};
  window.differ=(a,b)=>{let n=0;for(let i=0;i<a.length;i+=4)n+=Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])>24;return n/a.length*400};
  window.shot=(s={},view={})=>{const keep={...current},was={...rot};Object.assign(current,s);Object.assign(rot,view);draw();const a=read();current=keep;rot=was;return a};
 });
 await p.setInputFiles('#file',{name:'tent.obj',mimeType:'text/plain',buffer:Buffer.from(obj)});
 await p.waitForFunction(()=>custom?.file.name==='tent.obj'&&!loading&&!!model);
 const r=await p.evaluate(()=>{
  pause();time=2;draw();const base=read(),kinds={};
  const map=read(frame.fbo);for(let i=3;i<map.length;i+=4)kinds[map[i]]=(kinds[map[i]]||0)+1;
  let filled=0;const [x,y]=[96,60],w=canvas.width/x,h=canvas.height/y;
  for(let j=0;j<y;j++)for(let i=0;i<x;i++){let m=0;for(let v=0;v<h;v+=2)for(let u=0;u<w;u+=2){const k=4*((j*h+v|0)*canvas.width+(i*w+u|0));m=Math.max(m,base[k]+base[k+1]+base[k+2])}filled+=m>30}
  const change=(s,v)=>+differ(base,shot(s,v)).toFixed(2);
  const out={stage:useStage(current),projection:current.projection,filled:filled/x/y,kinds,turn:change({},{x:1}),zoom:change({},{zoom:1.6}),
   water:change({water:0}),fog:change({fog:0}),torch:change({torch:0}),wind:change({wind:0}),surface:change({projection:1}),black:change({projection:0}),glade:change({place:1}),hall:change({place:2}),
   rain:change({weather:1}),snow:change({weather:2}),storm:change({weather:3})};
  time=3.75;draw();const still=read();for(const [i,k] of ['','orbit','push','crane','fixed'].entries())if(i)out[k]=+differ(still,shot({flight:i})).toFixed(2);time=2;
  out.loop=0;out.dark=0;
  for(const s of [{},{place:1,weather:1,flight:1},{place:2,weather:2,flight:2},{weather:3,flight:3}]){time=2.45;const a=shot(s);time=17.45;out.loop=Math.max(out.loop,differ(a,shot(s)));}
  // From every side the model stays in sight.
  const seen=(s,x)=>{shot(s,{x});Object.assign(current,s);const keep=rot.x;rot.x=x;draw();rot.x=keep;const m=read(frame.fbo);let n=0;for(let i=3;i<m.length;i+=4)n+=m[i]===7;return n};
  const was={...current};out.seen=[0,1,2].map(place=>{const v=[0,1,2,3,4,5].map(x=>seen({place},x));return +(Math.min(...v)/Math.max(...v)).toFixed(2)});current=was;time=2;
  // Without the signs nothing may be left of the picture.
  Object.assign(current,{weather:3});draw();letters.bind();g.texImage2D(g.TEXTURE_2D,0,g.RGBA,384,384,0,g.RGBA,g.UNSIGNED_BYTE,new Uint8Array(384*384*4));draw();
  out.empty=read().reduce((m,v,i)=>i%4<3?Math.max(m,v):m,0);out.errors=[g.getError(),engine.gl.getError()];return out});
 console.log(JSON.stringify(r));
 assert(r.stage&&r.projection===3,'the night scene is the first view of a model');
 assert(r.filled>.97,'signs must fill the whole frame');
 for(const k of [1,2,3,4,6,7,8])assert(r.kinds[k]>100,'no material '+k);
 for(const k of ['turn','zoom','water','fog','torch','wind','surface','black','glade','hall','rain','snow','storm','orbit','push','crane','fixed'])assert(r[k]>.3,k+' changes nothing');
 assert(r.seen.every(v=>v>.35),'something hides the model');
 assert(r.loop<.01,'15 seconds must close into a loop');
 assert.equal(r.empty,0,'the picture has something besides signs');assert.deepEqual(r.errors,[0,0]);
 // A style saved by an earlier version keeps its own view.
 const kept=await p.evaluate(()=>{choose({...current,projection:1});const local=useLocal(current)&&!useStage(current);choose({...current,projection:3});return local});assert(kept);
 for(const s of ['astrolabe','knot','torus','cube']){await p.selectOption('#scene',s);assert(await p.evaluate(()=>useStage(current)),s);await snap('stage-'+s,900)}
 console.log('stage OK');
}).catch(e=>{console.error(String(e.message).slice(0,600));process.exitCode=1});
