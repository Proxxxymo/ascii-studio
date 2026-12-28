const {run,assert}=require('./studio-test.cjs');
run(async(p,snap,load,download)=>{
 assert.equal(await p.evaluate(()=>kind),'harbor');
 await p.waitForFunction(()=>audio()?.readyState>=2);
 const status=await p.evaluate(()=>[audio().duration,time,volumeNode?.gain.value,g.getError()]);
 console.log(status);
 await p.click('#play');await p.waitForFunction(()=>playing&&time>6.58,null,{timeout:3500});await p.click('#play');
 assert(await p.evaluate(()=>!playing&&!tickId&&audio().paused));
 await snap('beacon-preview',1180,{time:6.47});
 await p.click('#export');await p.click('#tabFrame');await p.selectOption('#res','2560');
 await download('png','../release/Примеры/Night-Beacon.png');
 await p.evaluate(()=>{if($('menu').open)$('menu').close()});
 await p.click('#export');await p.click('#tabVideo');await p.selectOption('#container','mp4');await p.selectOption('#res','1920');await p.selectOption('#fps','30');await p.selectOption('#quality','.75');
 console.log(await p.evaluate(()=>parameters()));assert(await p.isChecked('#withAudio'));
 const timer=setInterval(()=>p.locator('#msg').textContent({timeout:2000}).then(s=>console.log(s.slice(0,125))).catch(()=>{}),5000);
 try{await download('movie','../release/Примеры/Night-Beacon.mp4')}finally{clearInterval(timer)}
 assert.equal(await p.evaluate(()=>g.getError()),0);
});
