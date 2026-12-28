// Export must equal the preview, never contain the source; settings files, drag and drop, removal during analysis.
const fs=require('node:fs'),path=require('node:path');
const {run,assert}=require('./studio-test.cjs');
const photo=require('./control-photos.cjs').wood;
run(async(p,snap,load)=>{
 const png=async(size)=>{
  await p.click('#export');await p.evaluate(()=>{if(!$('tabFrame').disabled)$('tabFrame').click()});
  await p.selectOption('#res','manual');await p.fill('#longEdge',String(size));
  const wait=p.waitForEvent('download');await p.click('#png');const file=await (await wait).path();
  await p.waitForFunction(()=>!record&&!$('menu').open);
  return fs.readFileSync(file).toString('base64');
 };
 // Compare the PNG with a fresh draw of the preview canvas, pixel by pixel. The video card itself rounds
 // about a hundred values of the astrolabe differently from time to time, by 3 steps of 255 at most.
 const same=file=>p.evaluate(async file=>{
  const im=new Image();im.src='data:image/png;base64,'+file;await im.decode();
  const read=src=>{const c=make(im.width,im.height),x=c.getContext('2d',{willReadFrequently:true});x.drawImage(src,0,0);return x.getImageData(0,0,c.width,c.height).data};
  showOriginal(false);if(comparison)compare(false);surface.reset();draw();
  if(im.width!==canvas.width||im.height!==canvas.height)return 'size '+[im.width,im.height,canvas.width,canvas.height];
  const a=read(im),b=read(canvas);let n=0;for(let i=0;i<a.length;i++)n+=Math.abs(a[i]-b[i])>3;return n;
 },file);
 for(const scene of ['harbor','astrolabe','cosmos','knot']){
  await p.selectOption('#scene',scene);
  assert.equal(await same(await png(1920)),0,scene+' preview differs from PNG');
 }
 console.log('scenes: preview = PNG');
 await load(photo);await p.click('#enhance');
 const edge=await p.evaluate(()=>Math.max(canvas.width,canvas.height));
 const clean=await png(edge);assert.equal(await same(clean),0,'photo preview differs from PNG');
 await p.click('#original');assert(await p.evaluate(()=>original));
 assert.equal(await png(edge),clean,'the original leaked into the export');
 await p.click('#compare');assert(await p.evaluate(()=>comparison));
 assert.equal(await png(edge),clean,'the comparison leaked into the export');
 await p.evaluate(()=>compare(false));
 console.log('photo: original and comparison stay out of the export');
 // Settings: round trip, a 5.1 file without the new keys, damaged files.
 const settings=async(name,text)=>{await p.setInputFiles('#file',{name,mimeType:'application/json',buffer:Buffer.from(text)});await p.waitForFunction(()=>!loading);return p.evaluate(()=>[JSON.stringify(current),$('notice').textContent,!!media])};
 await p.evaluate(()=>choose({...current,detail:71,finish:2,night:33,palette:0,font:'Courier New'}));
 const dl=p.waitForEvent('download');await p.evaluate(()=>$('saveStyle').click());
 const text=fs.readFileSync(await (await dl).path(),'utf8');
 await p.click('#enhance');assert.notEqual(await p.evaluate(()=>JSON.stringify(current)),text);
 let r=await settings('new.json',text);assert.deepEqual(JSON.parse(r[0]),JSON.parse(text));assert(r[2],'settings must keep the photo');
 const old=JSON.parse(text);for(const k of ['finish','structure','adaptive','relief','stability','night','wind','water','beacon','fog','torch','travel','projection','metal','lockInk','orbit'])delete old[k];
 r=await settings('old.json',JSON.stringify(old));assert.equal(JSON.parse(r[0]).finish,0,'a 5.1 file opens in the classic finish');assert.equal(JSON.parse(r[0]).detail,71);
 const kept=r[0];
 for(const bad of ['{','{"detail":900}','{"set":"nope"}','{"font":"Evil"}','{"palette":1.5}']){r=await settings('bad.json',bad);assert.equal(r[0],kept,'a bad file changed settings');assert(r[1].startsWith('Ошибка'),bad+' '+r[1])}
 console.log('settings: new, 5.1 and damaged files');
 // Real drop event with a File in DataTransfer.
 const drop=(file,type)=>p.evaluate(async({data,name,type})=>{
  const bytes=Uint8Array.from(atob(data),c=>c.charCodeAt(0)),dt=new DataTransfer();dt.items.add(new File([bytes],name,{type}));
  document.body.dispatchEvent(new DragEvent('dragover',{dataTransfer:dt,bubbles:true,cancelable:true}));const on=document.body.classList.contains('drag');
  document.body.dispatchEvent(new DragEvent('drop',{dataTransfer:dt,bubbles:true,cancelable:true}));return on&&!document.body.classList.contains('drag');
 },{data:fs.readFileSync(file).toString('base64'),name:path.basename(file),type});
 await p.click('#removeFile');assert(await drop(photo,'image/jpeg'));
 await p.waitForFunction(()=>media?.naturalWidth&&!loading&&custom.file.name);
 console.log('drag and drop');
 // Removing the file or opening another one while a clip is being analyzed.
 for(const action of ['remove','replace']){
  await load('test-clip.mp4');
  const before=await p.evaluate(a=>{
   $('enhance').click();const busy=$('enhance').disabled;
   if(a==='remove')$('removeFile').click();else{$('scene').value='cosmos';updateScene()}
   return [busy,JSON.stringify(current)]},action);
  assert(before[0],'analysis did not start');await p.waitForTimeout(1500);
  const after=await p.evaluate(()=>[JSON.stringify(current),kind,!!media,$('enhance').textContent,$('undo').disabled,g.getError()]);
  assert.equal(after[0],before[1],action+' changed settings later');assert.deepEqual(after.slice(1,3),['cosmos',false]);assert(after[3].includes('Подобрать'));assert(after[4]);assert.equal(after[5],0);
 }
 console.log('removal during analysis\nstudio P0 OK');
}).catch(e=>{console.error(String(e.message).slice(0,600));process.exitCode=1});
