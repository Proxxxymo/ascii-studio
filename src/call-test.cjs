// The whole way of a frame: camera, signs, helper, driver, another program. Needs Windows and OBS Virtual Camera.
const {spawn}=require('node:child_process'),{chromium}=require('../engine-src/node_modules/playwright'),assert=require('node:assert/strict'),fs=require('node:fs');
(async()=>{
 const port=41911,help=spawn('../ASCII Studio.exe',['--port',port,'--no-window'],{cwd:__dirname});let log='';help.stdout.on('data',d=>log+=d);help.stderr.on('data',d=>log+=d);
 const open=async args=>chromium.launch({channel:'chrome',headless:true,args:['--use-fake-ui-for-media-stream',...args]});let a,b;
 try{
  const url='http://localhost:'+port+'/';let ok;for(let i=0;i<60&&!ok;i++){await new Promise(r=>setTimeout(r,250));ok=await fetch(url+'call/state').then(r=>r.json()).catch(()=>0)}
  assert(ok,'helper did not start: '+log);if(!ok.driver){console.log('skipped: no OBS Virtual Camera');return}
  // Another site cannot send a picture.
  assert.equal((await fetch(url+'call/start?w=1280&h=720',{method:'POST',headers:{Origin:'https://example.com'}})).status,403);
  a=await open(['--use-fake-device-for-media-stream']);const p=await a.newPage({viewport:{width:1390,height:940}});p.setDefaultTimeout(20000);const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.goto(url);await p.click('#camera');await p.waitForFunction(()=>isCamera()&&playing);await p.waitForTimeout(1200);await p.click('#cast');
  await p.waitForFunction(()=>cast?.sent>5||$('notice').textContent.includes('OBS'));if(!await p.evaluate(()=>!!cast)){console.log('skipped:',await p.textContent('#notice'));return}
  const rate=await p.evaluate(async()=>{const n=cast.sent,t=performance.now();await new Promise(r=>setTimeout(r,3000));return (cast.sent-n)/(performance.now()-t)*1000});
  // The receiver opens only the virtual camera.
  b=await open([]);const q=await b.newPage();await q.goto(url+'call/state');
  const got=await q.evaluate(async()=>{const list=await navigator.mediaDevices.enumerateDevices();let id=list.find(d=>d.label.startsWith('OBS Virtual'))?.deviceId;
   if(!id)return {list:list.map(d=>d.kind+' '+d.label)};
   const s=await navigator.mediaDevices.getUserMedia({video:{deviceId:{exact:id},width:1280,height:720}}),v=document.createElement('video');v.muted=true;v.srcObject=s;await v.play();await new Promise(r=>setTimeout(r,700));
   const c=document.createElement('canvas');c.width=v.videoWidth;c.height=v.videoHeight;const x=c.getContext('2d');x.drawImage(v,0,0);let n=0;const t=performance.now();await new Promise(done=>{const f=()=>{n++;performance.now()-t<2000?v.requestVideoFrameCallback(f):done()};v.requestVideoFrameCallback(f)});
   s.getTracks()[0].stop();return {w:c.width,h:c.height,fps:n/2,png:c.toDataURL()}});
  assert(got.png,'no virtual camera in '+JSON.stringify(got));fs.writeFileSync('../check/call.png',Buffer.from(got.png.split(',')[1],'base64'));
  // True averages of 20 x 20 dots.
  const averages=()=>{window.SMALL=src=>{const c=document.createElement('canvas');c.width=1280;c.height=720;const x=c.getContext('2d');x.drawImage(src,0,0,1280,720);const d=x.getImageData(0,0,1280,720).data,o=new Array(64*36*4).fill(0);for(let y=0;y<720;y++)for(let i=0;i<1280;i++)for(let k=0;k<4;k++)o[((y/20|0)*64+(i/20|0))*4+k]+=d[(y*1280+i)*4+k]/400;return o}};
  await p.evaluate(averages);await q.evaluate(averages);
  // Freeze the picture, so that both ends can be compared.
  await p.click('#freeze');await p.waitForTimeout(500);
  const small=await p.evaluate(()=>{return SMALL(canvas)});
  const seen=await q.evaluate(async()=>{const id=(await navigator.mediaDevices.enumerateDevices()).find(d=>d.label.startsWith('OBS Virtual')).deviceId,s=await navigator.mediaDevices.getUserMedia({video:{deviceId:{exact:id},width:1280,height:720}}),v=document.createElement('video');v.muted=true;v.srcObject=s;await v.play();await new Promise(r=>setTimeout(r,900));
   const a=SMALL(v);s.getTracks()[0].stop();return a});
  let d=0,m=0;for(let i=0;i<small.length;i++)if(i%4<3){d+=Math.abs(small[i]-seen[i]);m+=small[i]}const n=small.length*.75;
  console.log(JSON.stringify({sent:+rate.toFixed(1),size:got.w+'x'+got.h,fps:got.fps,diff:+(d/n).toFixed(2),mean:+(m/n).toFixed(1)}));
  assert(rate>15&&got.fps>15,'too slow');assert(got.w===1280&&got.h===720);assert(d/n<9,'colors or geometry differ');
  await p.click('#cast');assert.equal(await p.evaluate(()=>cast),null);await p.click('#cast');await p.waitForFunction(()=>cast?.sent>2);await p.selectOption('#scene','harbor');assert.equal(await p.evaluate(()=>cast),null,'the call goes on after the camera is off');
  assert.deepEqual(errors,[]);console.log('call OK');
 }finally{await a?.close();await b?.close();help.kill()}
})().catch(e=>{console.error(String(e.stack).slice(0,1500));process.exitCode=1});
