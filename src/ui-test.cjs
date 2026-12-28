// The panel as a person uses it: looks, undo, compare, zoom, framing, clipboard, and no control without effect.
const {run,assert}=require('./studio-test.cjs');
run(async(p,snap,load)=>{
 const style=()=>p.evaluate(()=>JSON.stringify(current)),grid=()=>p.evaluate(()=>gridSize.join());
 const quiet=()=>p.waitForFunction(()=>!loading&&!$('enhance').disabled&&!(media?.seeking));
 // Every visible slider changes the picture, in every kind of scene and look.
 const dead=()=>p.evaluate(()=>{
  document.querySelectorAll('aside details').forEach(d=>d.open=true);const bad=[];
  const read=()=>{draw();const a=new Uint8Array(canvas.width*canvas.height*4);g.readPixels(0,0,canvas.width,canvas.height,g.RGBA,g.UNSIGNED_BYTE,a);return a};
  for(const i of document.querySelectorAll('aside input[type=range]')){if(i.closest('[hidden]')||i.disabled||['stability','lockInk'].includes(i.id))continue;const keep={...current},r=[];
   for(const v of [i.min,i.max]){i.value=v;i.oninput();surface.reset();r.push(read())}
   let d=0;for(let k=0;k<r[0].length;k+=4)d+=Math.abs(r[0][k]-r[1][k])+Math.abs(r[0][k+1]-r[1][k+1])+Math.abs(r[0][k+2]-r[1][k+2]);
   if(d/(r[0].length/4)<.06)bad.push(kind+' '+(activeLook()?.name)+' '+i.id+' '+(d/(r[0].length/4)).toFixed(3));Object.assign(current,keep);sync()}
  draw();return bad});
 const bad=[];
 for(const scene of ['harbor','astrolabe','cosmos','knot']){await p.selectOption('#scene',scene);
  const n=await p.locator('#looks button').count();assert.equal(n,7);
  for(const i of scene==='knot'?[0,2,6]:[0,1,2,6]){await p.locator('#looks button').nth(i).click();assert.equal(await p.locator('#looks [aria-pressed=true]').count(),1);bad.push(...await dead())}}
 // A colorful still picture and a second one for the clipboard.
 const still=(w,h,s)=>p.evaluate(([w,h,s])=>{const c=make(w,h),x=c.getContext('2d'),l=x.createLinearGradient(0,0,w,h);l.addColorStop(0,'#101820');l.addColorStop(1,'#ffe0b0');x.fillStyle=l;x.fillRect(0,0,w,h);
  for(let i=0;i<40;i++){x.fillStyle='hsl('+i*s+' 60% '+(20+i*13%60)+'%)';x.beginPath();x.arc(i*211%w,i*137%h,18+i%5*9,0,7);x.fill()}return c.toDataURL().split(',')[1]},[w,h,s]);
 const a=await still(900,700,47);await load({name:'a.png',mimeType:'image/png',buffer:Buffer.from(a,'base64')});
 for(const i of [0,1,5,6]){await p.locator('#looks button').nth(i).click();bad.push(...await dead())}
 if(bad.length)console.log(bad.join('\n'));assert.equal(bad.length,0,'controls without effect');console.log('every slider works');
 // A photo goes to the GPU once, not on every step of a slider: a large one takes 150 ms to send.
 const sent=await p.evaluate(()=>{const f=source.upload,keep={...current};let n=0;source.upload=(x)=>{n++;f(x)};draw();n=0;for(let i=0;i<20;i++){$('exposure').value=30+i;$('exposure').oninput();draw()}source.upload=f;Object.assign(current,keep);sync();draw();return n});
 assert.equal(sent,0,'the photo is sent again on every step');
 // Undo and redo cover looks, sliders and the automatic settings.
 await p.locator('#looks button').first().click();const s0=await style();
 await p.locator('#looks button').nth(3).click();const s1=await style();assert.notEqual(s0,s1);
 await p.locator('#exposure').focus();await p.keyboard.press('ArrowRight');await p.keyboard.press('ArrowRight');const s2=await style();
 await p.keyboard.press('Control+z');await p.keyboard.press('Control+z');assert.equal(await style(),s1);
 await p.click('#undo');assert.equal(await style(),s0);await p.click('#redo');await p.keyboard.press('Control+Shift+z');await p.click('#redo');assert.equal(await style(),s2);assert(await p.isDisabled('#redo'));
 await p.click('#enhance');assert.equal(await style(),s1,'the look stays');await p.click('#undo');assert.equal(await style(),s2);
 await p.locator('label:has(#exposure) span').dblclick();assert.equal(await style(),s1,'double click returns the value of the look');
 // Size runs from small signs to large ones.
 const n0=+(await grid()).split(',')[0];await p.locator('#detail').focus();await p.keyboard.press('ArrowRight');assert(+(await grid()).split(',')[0]<n0,'right means larger signs');
 console.log('undo, redo');
 // The left half of the comparison is the source itself.
 const gap=await p.evaluate(()=>{$('compare').click();const c=make(canvas.width,canvas.height),x=c.getContext('2d',{willReadFrequently:true});const get=s=>{x.drawImage(s,0,0,c.width,c.height);return x.getImageData(0,0,c.width,c.height).data};
  const w=$('before').width,h=$('before').height;c.width=w;c.height=h;const u=get($('before')),v=get(media);let d=0;for(let i=0;i<u.length;i++)d+=Math.abs(u[i]-v[i]);return d/u.length});
 assert(gap<1.5,'before is not the source '+gap);await p.click('#plain');assert(await p.isHidden('#before'));
 for(const scene of ['astrolabe','harbor']){await p.selectOption('#scene',scene);await p.click('#compare');assert(await p.evaluate(()=>{const x=$('before').getContext('2d').getImageData(0,0,$('before').width,$('before').height).data;let n=0;for(let i=0;i<x.length;i+=4)n+=x[i]+x[i+1]+x[i+2]>30;return n/(x.length/4)>.05}),scene+' has no source');await p.click('#plain')}
 await p.selectOption('#scene','file');console.log('compare');
 // Zoom keeps the point under the cursor and never loses the picture.
 const box=()=>p.locator('#box').boundingBox();const b0=await box(),px=b0.x+b0.width*.7,py=b0.y+b0.height*.3;
 await p.mouse.move(px,py);await p.mouse.wheel(0,-600);let b=await box();assert(b.width>b0.width*1.2);
 assert(Math.abs((px-b.x)/b.width-.7)<.01&&Math.abs((py-b.y)/b.height-.3)<.01);
 await p.mouse.down();await p.mouse.move(px+3000,py+3000);await p.mouse.up();b=await box();const st=await p.locator('#stage').boundingBox();assert(b.x<=st.x+1&&b.y<=Math.max(st.y,b0.y)+1);
 await p.keyboard.press('Digit0');b=await box();assert(Math.abs(b.width-b0.width)<1);console.log('zoom');
 // Framing: fixed proportions, export size, undo, whole frame again.
 const ratio=()=>p.evaluate(()=>[canvas.width/canvas.height,...mediaSize(),custom.source.naturalWidth||custom.source.videoWidth]);
 const before=await style();await p.click('#crop');await p.click('#ratios [value="0.8"]');
 const c=await p.locator('#cropBox').boundingBox();await p.mouse.move(c.x+c.width-3,c.y+c.height-3);await p.mouse.down();await p.mouse.move(c.x+c.width-60,c.y+c.height-60,{steps:4});await p.mouse.up();
 const d=await p.locator('#cropBox').boundingBox();assert(d.width<c.width-30&&Math.abs(d.width/d.height-.8)<.01,'proportions '+d.width/d.height);assert(Math.abs(d.x-c.x)<1);
 await p.keyboard.press('ArrowLeft');await p.keyboard.press('Enter');await quiet();let r=await ratio();assert(Math.abs(r[0]-.8)<.01&&r[1]<600&&r[3]===900,JSON.stringify(r));
 await p.click('#undo');await quiet();r=await ratio();assert.equal(r[1],900);assert.equal(await style(),before);
 await p.click('#redo');await quiet();assert(Math.abs((await ratio())[0]-.8)<.01);
 await p.click('#crop');await p.click('#cropWhole');await quiet();assert.equal((await ratio())[1],900);
 await p.click('#crop');await p.keyboard.press('Escape');assert(await p.isHidden('#cropper'));console.log('framing a photo');
 // A video is framed for the preview, the measure and the export alike.
 await load('test-clip.mp4');await quiet();const v0=await ratio();
 await p.click('#crop');await p.click('#ratios [value="1"]');await p.click('#cropApply');await quiet();const v1=await ratio();
 assert(Math.abs(v1[0]-1)<.02&&v1[1]<v0[1],JSON.stringify([v0,v1]));
 await p.click('#export');await p.evaluate(()=>{$('res').value='1280';$('until').value=.4;estimate()});assert((await p.textContent('#estimate')).startsWith('1280 × 1280'));
 const wait=p.waitForEvent('download');await p.click('#movie');const f=await wait;assert(/-ascii\.mp4$/.test(f.suggestedFilename()));await p.waitForFunction(()=>!record&&!$('menu').open);
 await p.click('#undo');await quiet();assert.equal((await ratio())[1],v0[1]);console.log('framing a video');
 // A picture from the clipboard opens as a file. Shortcuts do not depend on the layout.
 const pasted=await still(640,480,91);
 await p.evaluate(async b=>{const t=new DataTransfer();t.items.add(new File([Uint8Array.from(atob(b),c=>c.charCodeAt(0))],'image.png',{type:'image/png'}));document.dispatchEvent(new ClipboardEvent('paste',{clipboardData:t,bubbles:true,cancelable:true}))},pasted);
 await p.waitForFunction(()=>media?.naturalWidth===640&&!loading);assert(await p.isDisabled('#undo'),'history belongs to one file');
 await p.evaluate(()=>document.body.dispatchEvent(new KeyboardEvent('keydown',{key:'ы',code:'KeyS',ctrlKey:true,bubbles:true,cancelable:true})));
 assert(await p.evaluate(()=>$('menu').open));assert.equal(await p.inputValue('#res'),'2560');await p.click('#close');
 await p.selectOption('#scene','cosmos');await p.click('#export');assert.equal(await p.inputValue('#res'),'1920');await p.click('#close');await p.selectOption('#scene','file');
 // Broken file: a clear message, the work stays.
 await p.setInputFiles('#file',{name:'x.heic',mimeType:'image/heic',buffer:Buffer.from('nope')});await p.waitForFunction(()=>!loading&&$('notice').textContent);
 assert((await p.textContent('#notice')).includes('не читает'));assert.equal(await p.evaluate(()=>media.naturalWidth),640);
 // Layout holds at any width, controls have names.
 for(const w of [2560,1390,1100,814,768,390,320]){await p.setViewportSize({width:w,height:880});await p.waitForTimeout(60);
  const o=await p.evaluate(()=>[document.documentElement.scrollWidth-innerWidth,...['#viewBar','header','aside'].map(s=>{const e=document.querySelector(s);return e.scrollWidth-e.clientWidth})]);assert(o.every(v=>v<=1),w+' '+o)}
 const unnamed=await p.evaluate(()=>[...document.querySelectorAll('button,select,input')].filter(e=>!(e.ariaLabel||e.textContent.trim()||e.closest('label')||e.title)&&e.id!=='file').map(e=>e.id));assert.deepEqual(unnamed,[]);
 assert.equal(await p.evaluate(()=>g.getError()),0);console.log('ui OK');
}).catch(e=>{console.error(String(e.message).slice(0,1500));process.exitCode=1});
