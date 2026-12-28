// Saved looks, words, a photo in motion, smaller signs on the object, trimming, SVG and the simplified preview.
const fs=require('node:fs');const {run,assert}=require('./studio-test.cjs');
run(async(p,snap,load)=>{
 p.setDefaultTimeout(15000);
 const still=(w,h,s)=>p.evaluate(([w,h,s])=>{const c=make(w,h),x=c.getContext('2d'),l=x.createLinearGradient(0,0,w,h);l.addColorStop(0,'#101820');l.addColorStop(1,'#ffe0b0');x.fillStyle=l;x.fillRect(0,0,w,h);
  for(let i=0;i<40;i++){x.fillStyle='hsl('+i*s+' 60% '+(20+i*13%60)+'%)';x.beginPath();x.arc(i*211%w,i*137%h,18+i%5*9,0,7);x.fill()}return c.toDataURL().split(',')[1]},[w,h,s]);
 const photo=async(name,...a)=>load({name,mimeType:'image/png',buffer:Buffer.from(await still(...a),'base64')});
 const style=()=>p.evaluate(()=>({...current})),grid=()=>p.evaluate(()=>gridSize);
 const quiet=()=>p.waitForFunction(()=>!loading&&!$('enhance').disabled&&!(media?.seeking));
 const saved=async id=>{const d=p.waitForEvent('download',{timeout:60000});await p.click(id);const f=await d;return [f.suggestedFilename(),fs.readFileSync(await f.path())]};
 await photo('a.png',900,700,47);

 // Saved looks: name, another photo with its own light, reload, removal and its undo.
 await p.evaluate(()=>{$('exposure').value=defaults().exposure+9;$('exposure').oninput();$('weight').value=81;$('weight').oninput();current.palette=2;sync();draw();commit()});
 await p.click('#keepLook');await p.keyboard.type('Мята');await p.keyboard.press('Enter');
 const pressed=()=>p.evaluate(()=>[...document.querySelectorAll('#looks [aria-pressed=true],#mine [aria-pressed=true]')].length);
 assert.equal(await pressed(),1);assert((await p.textContent('#detailVal')).includes('в ряд'));
 await p.locator('#looks button').first().click();assert.equal((await style()).palette,0);assert.equal(await pressed(),1);
 await photo('b.png',640,800,91);const before=await style();
 await p.locator('#mine button').first().click();let s=await style();
 assert.equal(s.weight,81);assert.equal(s.palette,2);assert.equal(s.exposure,Math.min(100,await p.evaluate(()=>defaults().exposure)+9),'light is measured on every photo');
 await p.click('#undo');assert.deepEqual(await style(),before);
 await p.reload();await photo('a.png',900,700,47);assert.equal(await p.inputValue('#mine input'),'Мята');
 await p.locator('#mine .icon').click();assert.equal(await p.locator('#mine canvas').count(),0);await p.click('#notice button');assert.equal(await p.locator('#mine canvas').count(),1);
 await p.selectOption('#scene','knot');assert.equal(await p.locator('#mine canvas').count(),0,'a photo look is offered for a model');await p.selectOption('#scene','file');
 console.log('looks');

 // Words: read the grid back and find the phrase, in any alphabet. Tone still follows the picture.
 await p.locator('#looks button').first().click();
 const words=await p.evaluate(()=>{$('set').value='words';$('set').onchange();$('phrase').value='Ёлка, 2026! 🎄\n';$('phrase').oninput();
  const read=()=>{const [w,h]=render(current,'text'),b=readCells(cells,w,h);return Array.from({length:h},(_,j)=>Array.from({length:w},(_,i)=>chars[b[((h-1-j)*w+i)*4+3]]).join(''))};
  const text=read(),light=[];const o={phrase:current.phrase,lines:text.join('\n'),err:g.getError()};
  const c=make(16,1),x=c.getContext('2d');for(let i=0;i<16;i++){x.fillStyle='rgb('+[i,i,i].map(v=>v*17)+')';x.fillRect(i,0,1,1)}
  frame.resize(canvas.width,canvas.height);source.upload(c);drawSource({rocks:source,t:0,media:1,aspect:1},canvas.width,canvas.height,frame.fbo);g.bindFramebuffer(g.FRAMEBUFFER,null);frame.bind();g.generateMipmap(tex2);held=null;
  render(current);const t=make(canvas.width,canvas.height),y=t.getContext('2d');y.drawImage(canvas,0,0);const d=y.getImageData(0,0,t.width,t.height).data;
  for(let i=0;i<16;i+=3){let n=0,k=0;for(let q=0;q<t.height;q+=3)for(let u=Math.floor((i+.2)*t.width/16);u<(i+.8)*t.width/16;u++){const j=(q*t.width+u)*4;n+=d[j]+d[j+1]+d[j+2];k++}light.push(n/k)}
  draw();commit();o.light=light;return o});
 assert.equal(words.phrase,'Ёлка, 2026!');assert(words.lines.split('Ёлка, 2026!').length>40,'words are not whole');assert.equal(words.err,0);
 words.light.forEach((v,i)=>assert(!i||v>=words.light[i-1]*.97,'tone of words '+words.light));assert(words.light.at(-1)>words.light[2]*1.5);
 await p.locator('#looks button',{hasText:'Ночь'}).click();assert.equal((await style()).set,'classic','words need the regular grid');await p.click('#undo');assert.equal((await style()).set,'words');
 await p.evaluate(()=>{$('set').value='classic';$('set').onchange();commit()});console.log('words');

 // SVG holds the same picture: draw it and compare with PNG.
 const svg=async()=>p.evaluate(async()=>{const text=vectorPicture(1800),im=new Image();im.src=URL.createObjectURL(new Blob([text],{type:'image/svg+xml'}));await im.decode();
  const w=300,h=Math.round(w*canvas.height/canvas.width),get=src=>{const c=make(w,h),x=c.getContext('2d',{willReadFrequently:true});x.imageSmoothingQuality='high';x.fillRect(0,0,w,h);if(src===canvas)displayFrame(c,w);const t=make(1200,Math.round(1200*h/w)),y=t.getContext('2d');y.imageSmoothingQuality='high';y.drawImage(src,0,0,t.width,t.height);x.drawImage(t,0,0,w,h);return x.getImageData(0,0,w,h).data};
  const a=get(im),b=get(canvas);let d=0,n=0,m=0;for(let i=0;i<a.length;i+=4)for(let k=0;k<3;k++){d+=Math.abs(a[i+k]-b[i+k]);n+=a[i+k];m+=b[i+k]}
  return {diff:d/(w*h*3),svg:n/(w*h*3),png:m/(w*h*3),mb:text.length/1e6,uses:text.split('<use').length-1,font:/<text|font-family/.test(text)}});
 let v=await svg();console.log('svg',JSON.stringify(v));assert(v.uses>3000&&!v.font);assert(Math.abs(v.svg/v.png-1)<.12&&v.diff<v.png*.22,'SVG differs from the picture');

 // Smaller signs on the object only.
 const near=await p.evaluate(()=>{draw();const plain=gridSize[0];maskLayer.getContext('2d').fillStyle='#000';mc.fillRect(0,0,maskLayer.width,maskLayer.height);mc.fillStyle='#fff';mc.fillRect(0,0,maskLayer.width/2,maskLayer.height);
  originalMask=mc.getImageData(0,0,maskLayer.width,maskLayer.height);focusReady=true;current.focus=78;applyMask();sync();draw();
  const {cells,small,grid:[w,h]}=print.last,b=readCells(cells,w,h),mark=[0,0];for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=(y*w+x)*4;if(!b[i+3]&&b[i]>127)mark[+(x>=w/2)]++}
  return {plain,w,small:!!small,left:mark[0]/(w*h/2),right:mark[1]/(w*h/2),shown:!$('fine').closest('label').hidden,text:$('detailVal').value}});
 console.log('object',JSON.stringify(near));assert(near.small&&near.left>.95&&near.right<.05&&near.shown);assert(near.w<near.plain&&near.w*2>near.plain*1.4);
 v=await svg();assert(Math.abs(v.svg/v.png-1)<.12&&v.diff<v.png*.22,'SVG with two sizes '+JSON.stringify(v));
 await p.evaluate(()=>{$('fine').click()});assert.equal(await p.evaluate(()=>!!print.last.small),false);assert.equal(await p.isHidden('#features'),true);
 await p.evaluate(()=>{$('fine').click();$('photoFocus').click();commit()});

 // A photo in motion: the first and the last frame meet, the middle of a gathered picture is the photo itself.
 await p.click('#animate');assert(await p.evaluate(()=>playing&&duration===6));
 const mot=await p.evaluate(()=>{pause();const at=t=>{time=t;draw();const a=new Uint8Array(canvas.width*canvas.height*4);g.readPixels(0,0,canvas.width,canvas.height,g.RGBA,g.UNSIGNED_BYTE,a);return a},gap=(a,b)=>{let n=0;for(let i=0;i<a.length;i+=4)n+=Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2]);return n/(a.length/4*3)},mean=a=>a.reduce((n,v,i)=>n+(i%4<3?v:0),0)/(a.length/4*3);
  const o={},keep=live;live=null;const plain=at(0);live=keep;o.plain=mean(plain);
  for(const fx of [1,2,3]){setLive({...live,effect:fx});const start=at(0),end=at(6-1e-4),mid=at(3.6),run=at(1.2);o[fx]={seam:gap(start,end),step:gap(at(1),at(1+1/30)),mid:gap(mid,plain),run:gap(run,plain),dark:mean(start)}}
  setLive({...live,effect:2,loop:false});o.stay=gap(at(5.9),plain);setLive({...live,effect:1,loop:true});return o});
 console.log('motion',JSON.stringify(mot,(k,x)=>typeof x==='number'?+x.toFixed(2):x));
 for(const fx of [1,2,3]){assert(mot[fx].seam<=Math.max(.8,mot[fx].step*1.6),'seam '+fx);assert(mot[fx].run>1)}
 for(const fx of [2,3]){assert(mot[fx].mid<.01,'the picture does not gather '+fx);assert(mot[fx].dark<mot.plain*.1)}assert(mot.stay<.01);
 assert(await p.locator('#looks button',{hasText:'Ночь'}).isDisabled());
 await p.click('#export');await p.evaluate(()=>{$('res').value='1280';$('fps').value='12';$('until').value=1;estimate()});let f=await saved('#movie');assert(f[1].length>50000&&f[0]==='a-ascii.mp4');await p.waitForFunction(()=>!record);
 await p.click('#undo');await p.click('#undo');await p.evaluate(()=>{if(live)setLive(null)});assert(await p.isHidden('#player'));assert.equal(await p.evaluate(()=>duration),0);
 console.log('live photo',f[1].length);

 // Trimming: handles, keys, playback and export follow the kept part.
 await load('test-clip.mp4');await quiet();const d=await p.evaluate(()=>duration);
 const drag=async(id,by)=>{const b=await p.locator(id).boundingBox();await p.mouse.move(b.x+4,b.y+15);await p.mouse.down();await p.mouse.move(b.x+4+by,b.y+15,{steps:4});await p.mouse.up();await quiet()};
 const line=await p.locator('#seek').boundingBox();await drag('#trimIn',(line.width-16)*.25);await drag('#trimOut',-(line.width-16)*.25);
 let t=await p.evaluate(()=>[inAt()/duration,outAt()/duration]);assert(Math.abs(t[0]-.25)<.02&&Math.abs(t[1]-.75)<.02,String(t));
 await p.locator('#trimIn').focus();await p.keyboard.press('ArrowLeft');await quiet();assert(await p.evaluate(()=>inAt()/duration)<t[0]);await p.keyboard.press('Control+z');await quiet();assert(Math.abs(await p.evaluate(()=>inAt()/duration)-t[0])<.001);
 await p.click('#play');await p.waitForFunction(()=>!playing);const stop=await p.evaluate(()=>[time,outAt()]);assert(Math.abs(stop[0]-stop[1])<.12,String(stop));
 await p.click('#play');await p.waitForTimeout(80);assert(await p.evaluate(()=>time>=inAt()-.06&&time<outAt()),'playback starts at the first handle');await p.evaluate(()=>pause());
 await p.click('#export');assert(Math.abs(+await p.inputValue('#from')-d*t[0])<.01&&Math.abs(+await p.inputValue('#until')-d*t[1])<.01);f=await saved('#movie');await p.waitForFunction(()=>!record);
 const got=await p.evaluate(async b=>{const r=openInput(new Blob([Uint8Array.from(atob(b),c=>c.charCodeAt(0))])),k=await r.getPrimaryVideoTrack(),n=await k.computeDuration();r.dispose();return n},f[1].toString('base64'));
 assert(Math.abs(got-d*(t[1]-t[0]))<.06,'length '+got);await p.click('#trimReset');assert.equal(await p.evaluate(()=>outAt()-inAt()),d);console.log('trim',got.toFixed(2));

 // The simplified preview changes neither the grid nor the saved file.
 for(const scene of ['harbor','file']){if(scene==='file')await photo('a.png',900,700,47);else await p.selectOption('#scene',scene);
  const full=[await grid(),await p.evaluate(()=>canvas.width)];await p.evaluate(()=>{$('preview').value='fast';$('preview').onchange()});
  assert.deepEqual(await grid(),full[0],scene);assert.equal(await p.evaluate(()=>canvas.width),full[1]/2);
  if(scene==='file'){const png=async()=>{await p.click('#export');const r=await saved('#png');await p.waitForFunction(()=>!record);return r[1]};const fast=await png();await p.evaluate(()=>{$('preview').value='full';$('preview').onchange()});assert(fast.equals(await png()),'saved file depends on the preview')}
  else await p.evaluate(()=>{$('preview').value='full';$('preview').onchange()})}
 assert.equal(await p.evaluate(()=>{preview='auto';for(let i=0;i<9;i++)slower();const s=canvas.width;autoScale=1;applyPreview();draw();return s<canvas.width&&!slower.length}),true);console.log('preview');

 // Two fingers zoom around the point between them.
 const z=await p.evaluate(()=>{const s=$('stage').getBoundingClientRect(),X=s.left+s.width/2,Y=s.top+s.height/2,ev=(type,id,x)=>$('box').dispatchEvent(new PointerEvent(type,{pointerType:'touch',pointerId:id,clientX:x,clientY:Y,bubbles:true,cancelable:true}));
  const cap=$('box').setPointerCapture;$('box').setPointerCapture=()=>{};ev('pointerdown',1,X-50);ev('pointerdown',2,X+50);ev('pointermove',1,X-100);ev('pointermove',2,X+100);const r=[view.zoom,view.x];ev('pointerup',1,X);ev('pointerup',2,X);$('box').setPointerCapture=cap;const end=[...r,fingers.size,pinch];zoomReset();return end});
 assert(Math.abs(z[0]-2)<.01&&Math.abs(z[1])<1&&z[2]===0&&z[3]===null,String(z));
 // A photo larger than the video card can hold is reduced, not lost.
 const wide=await p.evaluate(()=>{const c=picture(Object.create(HTMLImageElement.prototype,{naturalWidth:{value:10},naturalHeight:{value:10}}));return [widest>=2048,c.naturalWidth]});assert.deepEqual(wide,[true,10]);
 assert.equal(await p.evaluate(()=>g.getError()),0);console.log('features OK');
}).catch(e=>{console.error(String(e.stack).slice(0,1500));process.exitCode=1});
