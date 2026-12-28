// Type on black: gaps are truly black, the tone is monotone, moving pictures hold their signs, the engine option matches.
const fs=require('node:fs');const {run,assert}=require('./studio-test.cjs');
run(async p=>{
 await p.addScriptTag({content:fs.readFileSync('../engine/ascii-surface.js','utf8')});
 const r=await p.evaluate(()=>{
  const W=960,H=600,src=make(W,H),x=src.getContext('2d',{alpha:false}),out=make(W,H),s=AsciiSurface.create(out,{look:'type',columns:120}),G=out.getContext('webgl2');
  const px=()=>{const a=new Uint8Array(W*H*4);G.readPixels(0,0,W,H,G.RGBA,G.UNSIGNED_BYTE,a);return a};
  const mean=a=>{let n=0;for(let i=0;i<a.length;i+=4)n+=a[i]+a[i+1]+a[i+2];return n/(a.length/4*3)};
  const black=a=>{let n=0;for(let i=0;i<a.length;i+=4)n+=a[i]+a[i+1]+a[i+2]<6;return n/(a.length/4)};
  const tone=[];for(let k=0;k<=16;k++){x.fillStyle='rgb('+[k,k,k].map(v=>v*255/16)+')';x.fillRect(0,0,W,H);s.draw(src);const a=px();tone.push([+mean(a).toFixed(1),+black(a).toFixed(2)])}
  // A moving picture with grain.
  let seed=7;const rnd=()=>(seed=seed*16807%2147483647)/2147483647,big=make(W+300,H),b=big.getContext('2d');
  const sky=b.createLinearGradient(0,0,0,H);sky.addColorStop(0,'#1c2f52');sky.addColorStop(1,'#d9a878');b.fillStyle=sky;b.fillRect(0,0,W+300,H);
  for(let i=0;i<60;i++){b.fillStyle='hsl('+rnd()*360+' 40% '+(15+rnd()*60)+'%)';b.beginPath();b.ellipse(rnd()*(W+300),150+rnd()*430,20+rnd()*70,12+rnd()*50,rnd()*3,0,7);b.fill()}
  const noise=[0,1,2,3].map(()=>{const c=make(W,H),n=c.getContext('2d'),d=n.createImageData(W,H);for(let i=0;i<d.data.length;i+=4){d.data[i]=d.data[i+1]=d.data[i+2]=rnd()*255;d.data[i+3]=9}n.putImageData(d,0,0);return c});
  const series=(speed,stability)=>{s.reset();let prev,f=0;for(let n=0;n<=20;n++){x.drawImage(big,-n*speed,0);x.drawImage(noise[n%4],0,0);s.draw(src,{time:n/30,motion:true,stability,stream:'v'});const c=s.readCells().rgba;if(prev)for(let i=3;i<c.length;i+=4)f+=c[i]!==prev[i];prev=c}return +(f/20/(prev.length/4)*100).toFixed(2)};
  const o={tone,still:[series(0,0),series(0,.66)],pan:[series(.35,0),series(.35,.66)]};
  x.drawImage(big,0,0);s.draw(src);const plain=px();s.draw(src,{chars:'.'});o.dots=mean(px())/mean(plain);
  o.cells=s.readCells().split.every(v=>!v);o.err=G.getError();s.destroy();return o});
 console.log(JSON.stringify(r));
 // Every slider a person can see must change the picture, and detail must change the size of signs.
 const ui=await p.evaluate(async()=>{
  document.querySelectorAll('aside details').forEach(d=>d.open=true);
  const c=make(900,700),x=c.getContext('2d'),l=x.createLinearGradient(0,0,900,700);l.addColorStop(0,'#101820');l.addColorStop(1,'#ffe0b0');x.fillStyle=l;x.fillRect(0,0,900,700);
  for(let i=0;i<40;i++){x.fillStyle='hsl('+i*47+' 60% '+(20+i*13%60)+'%)';x.beginPath();x.arc(i*211%900,i*137%700,18+i%5*9,0,7);x.fill()}
  const f=new DataTransfer;f.items.add(new File([await new Promise(r=>c.toBlob(r))],'t.png',{type:'image/png'}));$('file').files=f.files;$('file').dispatchEvent(new Event('change',{bubbles:true}));
  for(let i=0;i<100&&!(media?.naturalWidth===900&&!loading);i++)await new Promise(r=>setTimeout(r,50));
  const dead=[];let n=0;const read=()=>{draw();const a=new Uint8Array(canvas.width*canvas.height*4);g.readPixels(0,0,canvas.width,canvas.height,g.RGBA,g.UNSIGNED_BYTE,a);return a};
  for(const i of document.querySelectorAll('aside input[type=range]')){if(i.closest('[hidden]')||i.disabled)continue;n++;const keep={...current},r=[];
   for(const v of [i.min,i.max]){i.value=v;i.dispatchEvent(new Event('input',{bubbles:true}));r.push(read())}
   let d=0;for(let k=1;k<r[0].length;k+=4)d+=Math.abs(r[0][k]-r[1][k]);if(d/(r[0].length/4)<.5)dead.push(i.id);Object.assign(current,keep);sync()}
  const grid=[0,37,84,100].map(v=>{current.detail=v;draw();return gridSize[0]});return {finish:current.finish,n,dead,grid}});
 console.log(JSON.stringify(ui));assert.equal(ui.finish,3);assert(ui.n>10);assert.deepEqual(ui.dead,[],'sliders without effect');
 ui.grid.forEach((v,i)=>assert(!i||v>ui.grid[i-1]));assert(ui.grid[0]<ui.grid[2]*.5);
 r.tone.forEach(([m],i)=>assert(!i||m>=r.tone[i-1][0]-1,'tone falls at '+i));
 assert.equal(r.tone[0][0],0);assert(r.tone.at(-1)[1]>.18,'white must keep black gaps');assert(r.tone.at(-1)[0]>85);
 assert(r.still[1]<.5&&r.pan[1]<r.pan[0]*.5,'signs flicker');assert(r.dots<.25,'a poor alphabet must darken the picture: something but signs is drawn');
 assert.equal(r.err,0);console.log('print OK');
}).catch(e=>{console.error(String(e.message).slice(0,900));process.exitCode=1});
