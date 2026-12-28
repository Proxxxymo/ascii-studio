// A minute of variable frame rate video with sound: written to disk, in step, memory flat, cancel leaves no file.
// Needs Python with imageio_ffmpeg. Flashes and beeps coincide every 5 seconds.
const {execFileSync}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {run,assert}=require('./studio-test.cjs');
const ff=execFileSync('python',['-c','import imageio_ffmpeg as f;print(f.get_ffmpeg_exe())']).toString().trim();
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ascii-long-')),src=path.join(dir,'vfr.mp4'),out=path.join(dir,'out.mp4');
// Uneven timing: about 60, then 20, then 8 frames per second, in turn.
execFileSync(ff,['-v','error','-f','lavfi','-i',"color=c=0x182430:s=1280x720:r=60:d=60,drawbox=x='mod(t*90\\,1200)':y=300:w=90:h=90:c=0x8090a0:t=fill,drawbox=c=white:t=fill:enable='lt(mod(t\\,5)\\,.25)*gt(t\\,1)',select='if(lt(mod(t\\,3)\\,1)\\,1\\,if(lt(mod(t\\,3)\\,2)\\,not(mod(n\\,3))\\,not(mod(n\\,7))))'",
 '-f','lavfi','-i',"aevalsrc='if(lt(mod(t,5),.25)*gt(t,1),.6*sin(6283*t),0)':s=48000:d=60",'-fps_mode','vfr','-c:v','libx264','-preset','veryfast','-c:a','aac','-shortest',src]);
const near=(a,b)=>a.map(x=>Math.min(...b.map(y=>Math.abs(x-y))));
run(async(p,snap,load)=>{
 await load(src);
 await p.evaluate(()=>{window.showSaveFilePicker=async o=>(await navigator.storage.getDirectory()).getFileHandle('export.mp4',{create:true})});
 const size=()=>p.evaluate(async()=>(await (await (await navigator.storage.getDirectory()).getFileHandle('export.mp4',{create:true})).getFile()).size);
 const start=async()=>{await p.click('#export');await p.evaluate(()=>{$('res').value='1280';$('fps').value='30';$('quality').value='.11';$('disk').checked=true;estimate()});await p.click('#movie')};
 // Cancel in the middle.
 await start();await p.waitForFunction(()=>$('progress').value>.1);await p.click('#cancel');
 await p.waitForFunction(()=>!record);assert((await p.textContent('#msg')).includes('отменен'));assert.equal(await size(),0,'a cancelled export left data');
 assert.deepEqual(await p.evaluate(()=>[$('movie').disabled,g.getError()]),[false,0]);await p.click('#close');
 // Full export.
 const cdp=await p.context().newCDPSession(p),heap=async()=>{await cdp.send('HeapProfiler.collectGarbage');return p.evaluate(()=>performance.memory.usedJSHeapSize/1e6)};
 const h0=await heap(),t=Date.now();await start();await p.waitForFunction(()=>$('progress').value>.3);const h1=await heap();await p.waitForFunction(()=>$('progress').value>.9);const h2=await heap();
 await p.waitForFunction(()=>!record,null,{timeout:120000});console.log('export s',(Date.now()-t)/1000,'JS heap MB',[h0,h1,h2].map(Math.round),await p.textContent('#notice'));
 assert(h2-h1<40,'memory grows with length');
 const d=p.waitForEvent('download');await p.evaluate(async()=>download(await (await (await navigator.storage.getDirectory()).getFileHandle('export.mp4')).getFile(),'x.mp4'));await (await d).saveAs(out);
 // Where flashes and beeps begin in the result.
 const px=execFileSync(ff,['-v','error','-i',out,'-vf','scale=32:18','-pix_fmt','gray','-f','rawvideo','-'],{maxBuffer:1e8}),n=px.length/576;
 const light=Array.from({length:n},(_,i)=>px.subarray(i*576,i*576+576).reduce((a,b)=>a+b,0)/576),level=(Math.min(...light)+Math.max(...light))/2;
 const flash=light.map((v,i)=>v>level&&(i===0||light[i-1]<=level)?i/30:-1).filter(x=>x>=0);
 const pcm=execFileSync(ff,['-v','error','-i',out,'-ac','1','-ar','8000','-f','s16le','-'],{maxBuffer:1e8}),a=new Int16Array(pcm.buffer,pcm.byteOffset,pcm.length>>1),beep=[];
 for(let i=0,last=-9e9;i<a.length;i++)if(Math.abs(a[i])>3000){if(i-last>4000)beep.push(i/8000);last=i}
 console.log('frames',n,'audio s',a.length/8000,'MB',fs.statSync(out).size/1e6,'\nflash',flash.map(x=>x.toFixed(2)).join(' '),'\nbeep ',beep.map(x=>x.toFixed(2)).join(' '));
 assert(Math.abs(n-1800)<=3);assert.equal(flash.length,11);assert.equal(beep.length,11);
 assert(Math.max(...near(flash,beep))<.13,'sound and picture diverge');
 console.log('long video OK');
}).catch(e=>{console.error(String(e.message).slice(0,900));process.exitCode=1}).finally(()=>fs.rmSync(dir,{recursive:true,force:true}));
