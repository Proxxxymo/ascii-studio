const {run,assert}=require('./studio-test.cjs');
run(async(p,snap,load)=>{
 for(const [id,path] of [['dog',require('./control-photos.cjs').dog],['wood',require('./control-photos.cjs').wood],['portrait',require('./control-photos.cjs').portrait]]){
  await load(path);await p.click('#enhance');
  const data=await p.evaluate(()=>{
   const c=make(512,512),ctx=c.getContext('2d',{willReadFrequently:true});ctx.imageSmoothingQuality='high';
   function stats(){
    ctx.drawImage(canvas,0,0,c.width,c.height);const a=ctx.getImageData(0,0,c.width,c.height).data;
    let y=0;for(let i=0;i<a.length;i+=4)y+=a[i]*.26+a[i+1]*.6+a[i+2]*.14;
    return +(y/c.width/c.height).toFixed(2)
   }
   let values=[];
   for(let finish of [1,2,0]){
    current.finish=finish;
    values.push([0,1,2,0].map(i=>{$('presets').children[i].click();return stats()}))
   }return values;
  });console.log(id,data);for(const row of data){assert.equal(row[0],row[3]);assert(Math.max(...row)/Math.min(...row)<1.05)}
 }
});
