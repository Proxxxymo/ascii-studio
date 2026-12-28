// The webcam with a synthetic device: picture, mirror, recording with sound, saving a frame, switching off.
process.env.CHROME_ARGS='--use-fake-device-for-media-stream --use-fake-ui-for-media-stream';
const fs=require('node:fs');const {run,assert}=require('./studio-test.cjs');
run(async p=>{
 p.setDefaultTimeout(20000);
 await p.click('#camera');await p.waitForFunction(()=>isCamera()&&playing);await p.waitForTimeout(1300);
 let r=await p.evaluate(()=>[duration,$('player').hidden,$('cameraBar').hidden,$('crop').hidden,audio(),keptKey,g.getError()]);assert.deepEqual(r,[0,true,false,true,null,'camera',0]);
 assert.notEqual(await p.evaluate(async()=>{const a=canvas.toDataURL();await new Promise(r=>setTimeout(r,400));return a===canvas.toDataURL()}),true,'the picture stands still');
 const side=()=>p.evaluate(()=>{const c=make(64,36),x=c.getContext('2d');x.drawImage(picture(media),0,0,64,36);const a=x.getImageData(0,0,64,36).data;x.drawImage(media,0,0,64,36);const b=x.getImageData(0,0,64,36).data;let same=0,flip=0;for(let y=0;y<36;y++)for(let i=0;i<64;i++){same+=Math.abs(a[(y*64+i)*4]-b[(y*64+i)*4]);flip+=Math.abs(a[(y*64+i)*4]-b[(y*64+63-i)*4])}return [same,flip]});
 await p.click('#freeze');assert.equal(await p.textContent('#freeze'),'Продолжить');let s=await side();assert(s[1]<s[0]*.2,'mirror '+s);await p.click('#mirror');s=await side();assert(s[0]<s[1]*.2,'plain '+s);
 // Recording with a microphone. The length is the real one, and settings may change meanwhile.
 await p.check('#withMic');await p.click('#tape');await p.waitForFunction(()=>tape?.last>.3);assert(await p.isDisabled('#export'));assert(await p.isDisabled('#scene'));
 await p.locator('#looks button').nth(2).click();await p.waitForFunction(()=>tape.last>2.2);const wait=p.waitForEvent('download');await p.click('#tape');const f=await wait;await p.waitForFunction(()=>!tape);
 const info=await p.evaluate(async b=>{const r=openInput(new Blob([Uint8Array.from(atob(b),c=>c.charCodeAt(0))])),v=await r.getPrimaryVideoTrack(),a=await r.getPrimaryAudioTrack(),st=await v.computePacketStats();const o={video:await v.computeDuration(),audio:a&&await a.computeDuration(),w:v.displayWidth??await v.getDisplayWidth(),frames:st.packetCount};r.dispose();return o},fs.readFileSync(await f.path()).toString('base64'));
 console.log(f.suggestedFilename(),JSON.stringify(info));assert(info.video>2&&info.video<3.6&&info.audio>1.6&&info.w===1920&&info.frames>25);assert(!await p.isDisabled('#export'));
 // A saved frame does not end the session.
 await p.click('#export');assert(await p.isHidden('#tabs'));const png=p.waitForEvent('download');await p.click('#png');assert.equal((await png).suggestedFilename(),'camera-ascii.png');await p.waitForFunction(()=>!record&&playing);
 // The device is released when another picture is opened.
 const track=()=>p.evaluate(()=>window.kept0.readyState);await p.evaluate(()=>{window.kept0=custom.camera.getTracks()[0]});await p.selectOption('#scene','harbor');assert.equal(await track(),'ended');assert.equal(await p.locator('#scene [value=file]').count(),0);
 await p.click('#camera');await p.waitForFunction(()=>isCamera()&&playing);await p.evaluate(()=>{window.kept0=custom.camera.getTracks()[0]});await p.click('#removeFile');assert.equal(await track(),'ended');assert.equal(await p.evaluate(()=>kind),'cosmos');
 // Passes share texture units: the lighthouse must look the same before and after the camera.
 const coast=()=>p.evaluate(()=>{pause();time=2;for(let i=0;i<4;i++)draw();const c=make(320,200),x=c.getContext('2d');x.drawImage(canvas,0,0,320,200);return [...x.getImageData(0,0,320,200).data]});
 await p.selectOption('#scene','harbor');const after=await coast();await p.reload();await p.waitForFunction(()=>typeof draw==='function');await p.selectOption('#scene','harbor');const fresh=await coast();assert(after.reduce((n,v,i)=>n+Math.abs(v-fresh[i]),0)/fresh.length<.5,'the lighthouse is spoiled by the camera');
 // No access: a clear message, the scene stays.
 await p.evaluate(()=>{navigator.mediaDevices.getUserMedia=async()=>{throw new DOMException('x','NotAllowedError')}});await p.click('#camera');await p.waitForFunction(()=>$('notice').textContent.includes('Нет доступа'));
 assert.equal(await p.evaluate(()=>g.getError()),0);console.log('camera OK');
}).catch(e=>{console.error(String(e.stack).slice(0,1500));process.exitCode=1});
