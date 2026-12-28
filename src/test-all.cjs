// node test-all.cjs — every check, four browsers at a time. Prints only failures in full.
const {spawn}=require('node:child_process');
const list=[['kit-test.cjs'],['engine-test.cjs'],['studio-p0-test.cjs'],['keep-test.cjs'],['ui-test.cjs'],['feature-test.cjs'],['camera-test.cjs'],['call-test.cjs'],['walk-test.cjs'],['model-test.cjs'],['stage-test.cjs'],['legend-test.cjs'],['start-test.cjs'],['stability-test.cjs'],['print-test.cjs'],['tone-test.cjs'],['motion-test.cjs'],
 ['brightness-test.cjs'],['full-frame.cjs','six'],['auto-test.cjs'],['photo-test.cjs','six']].filter(x=>require('node:fs').existsSync(__dirname+'/'+x[0]));
let failed=0;
const one=a=>new Promise(ok=>{const t=Date.now();let log='';const c=spawn(process.execPath,a,{cwd:__dirname});
 for(const s of [c.stdout,c.stderr])s.on('data',d=>log+=d);
 c.on('close',code=>{const bad=code!==0;failed+=bad;console.log((bad?'FAIL ':/^skipped/m.test(log)?'skip ':'ok   ')+a[0]+' '+((Date.now()-t)/1000).toFixed(1)+' s'+(bad||process.argv.includes('-v')?'\n'+log.slice(-2500):''));ok()})});
(async()=>{const queue=[...list];await Promise.all([0,1,2,3].map(async()=>{while(queue.length)await one(queue.shift())}));
 console.log(failed?failed+' failed':'All '+list.length+' passed');process.exitCode=+!!failed})();
