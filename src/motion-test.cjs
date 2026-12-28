const {run,assert}=require('./studio-test.cjs');
run(async(p,snap,load,download)=>{
 await load('test-clip.mp4');
 const info=await p.evaluate(()=>[duration,media.duration,media.currentTime,$('enhance').hidden]);
 console.log('import video',info);assert(!info[3]);assert(Math.abs(info[0]-15)<.00001);
 await p.waitForFunction(()=>!$('enhance').disabled);await p.evaluate(()=>{$('exposure').value=31;$('exposure').oninput();commit()});
 const initial=await p.evaluate(()=>JSON.stringify(current));
 await p.click('#enhance');await p.waitForFunction(()=>!$('enhance').disabled);
 const sample=await p.evaluate(()=>[$('notice').textContent,media.currentTime,current.focus,current.stability]);
 console.log(sample);assert(sample[0].includes('· 6 ·'));assert.equal(sample[1],info[2]);assert.equal(sample[2],0);
 await p.click('#undo');assert.equal(await p.evaluate(()=>JSON.stringify(current)),initial);
 const data=await p.evaluate(()=>{
 const modes=[];
 for(let i of [0,1,2,1]){$('presets').children[i].click();modes.push(gridSize[0])}
 const currentStyle={...current,cut:0,finish:1,detail:57,adaptive:0,base:0};
 const tmp=make(960,600),ctx=tmp.getContext('2d',{alpha:false});
 const read=(n,shade,offset,stability)=>{
   ctx.fillStyle='rgb('+shade+','+shade+','+shade+')';ctx.fillRect(0,0,tmp.width,tmp.height);
   ctx.fillStyle='#fe220f';ctx.fillRect(offset,0,180,tmp.height);
   input(n/30,tmp,null,rot,false);
   const [w,h]=render({...currentStyle,stability});
   g.bindFramebuffer(g.FRAMEBUFFER,cells.fbo);
   const a=new Uint8Array(w*h*4);g.readPixels(0,0,w,h,g.RGBA,g.UNSIGNED_BYTE,a);
   g.bindFramebuffer(g.FRAMEBUFFER,null);
   return {w,h,a}
 };
 function pair(level){
   surface.reset();const a=read(0,103,10,level),b=read(1,106,210,level);
   let jitter=0,stale=0,visible=0,hot=0;
   for(let j=0;j<a.h;j++)for(let i=0;i<a.w;i++){
    const k=4*(i+j*a.w),x=(i+.5)*960/a.w;
    if(x>420&&a.a[k+3]!==b.a[k+3])jitter++;
    if(x>30&&x<170){visible++;stale+=b.a[k]-b.a[k+1]>15}
    if(x>230&&x<370)hot+=b.a[k]-b.a[k+1]>75
   }
   const cut=read(2,225,10,level);surface.reset();const plain=read(2,225,10,level);
   let wrong=0;
   for(let i=0;i<cut.a.length;i++) if(cut.a[i]!==plain.a[i])wrong++;
   return {jitter,stale,visible,hot,wrong}
 }
 const raw=pair(0),smooth=pair(80);
 surface.reset();draw();
 return {modes,raw,smooth,gl:g.getError()};
 });console.log(data);
 assert(data.modes[0]<data.modes[1]&&data.modes[1]<data.modes[2]);
 assert(data.raw.jitter>0&&data.smooth.jitter<data.raw.jitter*.3);assert.equal(data.smooth.stale,0);assert(data.smooth.hot>data.smooth.visible*.95);assert.equal(data.smooth.wrong,0);assert.equal(data.gl,0);
 await p.click('#export');await p.selectOption('#fps','30');assert.equal(await p.evaluate(()=>parameters().count),450);
 await p.fill('#from','1.25');await p.fill('#until','2.25');await p.selectOption('#fps','24');await p.selectOption('#res','1280');
 await p.selectOption('#container','webm');await download('movie','video-reimport.webm');
 await p.evaluate(()=>{if($('menu').open)$('menu').close()});
 await p.click('#removeFile');assert(await p.evaluate(()=>!media&&!custom&&kind==='cosmos'&&g.getError()===0));
 console.log('video OK')
});
