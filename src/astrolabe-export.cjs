// 15 s of «Астролябия» through the Studio export, with time and memory of the browser processes.
const {run,assert}=require('./studio-test.cjs');
const {execFileSync}=require('node:child_process');
const target=process.argv[2]||'Astrolabe.mp4';
run(async(p,snap,load,download)=>{
 await p.selectOption('#scene','astrolabe');
 const cdp=await p.context().browser().newBrowserCDPSession();
 const memory=async()=>{const {processInfo}=await cdp.send('SystemInfo.getProcessInfo');
  const ids=processInfo.map(x=>x.id).join(',');
  const rows=JSON.parse(execFileSync('powershell',['-NoProfile','-c',`ConvertTo-Json @(Get-Process -Id ${ids} -ErrorAction SilentlyContinue|ForEach-Object{$_.WorkingSet64})`],{encoding:'utf8'}));
  return Math.round([].concat(rows).reduce((a,b)=>a+b,0)/2**20)};
 const before=await memory();
 await p.click('#export');await p.click('#tabVideo');await p.selectOption('#container','mp4');await p.selectOption('#res','1920');await p.selectOption('#fps','30');await p.selectOption('#quality','.44');
 console.log(await p.evaluate(()=>parameters()));
 let peak=before,busy=false;const timer=setInterval(async()=>{if(busy)return;busy=true;try{peak=Math.max(peak,await memory())}catch{}busy=false},150);
 const began=Date.now();
 try{await download('movie',target)}finally{clearInterval(timer)}
 const seconds=(Date.now()-began)/1000;
 console.log('export, s',seconds.toFixed(1),'fps',(450/seconds).toFixed(1),'memory MB before/peak',before,peak);
 assert.equal(await p.evaluate(()=>g.getError()),0);
}).catch(e=>{console.error(String(e.message).slice(0,600));process.exitCode=1});
