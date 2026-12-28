const {run,assert}=require('./studio-test.cjs');
run(async(p,snap,load)=>{
await load(require('./control-photos.cjs').wood);await p.click('#enhance');
const report=await p.evaluate(()=>{
 const tones=[[1,1,1],[1,.65,.38],[.53,.76,1],[.3,1,.28],[1,.24,.1]];
 const ramp=make(1440,900),ctx=ramp.getContext('2d');
 for(let i=0;i<tones.length;i++)for(let j=0;j<20;j++){
 ctx.fillStyle='rgb('+tones[i].map(c=>Math.round(c*(j+1)*255/20)).join(',')+')';
 ctx.fillRect(j*72,i*180,72,180)
 }
 resize(1440,900);input(0,ramp,null,{},false);
 const target=make(canvas.width,canvas.height),l=target.getContext('2d',{willReadFrequently:true});
 const reports=[];
 for(const [finish,font,set] of [[0,'Consolas','classic'],[1,'Consolas','classic'],[1,'Courier New','classic'],[1,'Lucida Console','classic'],[1,'Consolas','type'],[1,'Consolas','signs'],[1,'Consolas','binary']]){
 const style={...current,font,set,exposure:50,shadows:50,contrast:50,saturation:50,highlight:50,detail:84,local:0,finish,base:0};
 render(style);l.drawImage(canvas,0,0);
 const d=l.getImageData(0,0,target.width,target.height).data;
 let array=[];
 for(let i=0;i<tones.length;i++){
 const row=[];
 for(let j=0;j<20;j++){
   let n=0,s=0;
   for(let y=Math.floor((i+.14)/5*target.height);y<(i+.86)/5*target.height;y++)for(let x=Math.floor((j+.15)/20*target.width);x<(j+.85)/20*target.width;x++){
    let k=4*(y*target.width+x);n++;s+=Math.max(d[k],d[k+1],d[k+2]);
   }row.push(Math.round(s/n))
 }
 array.push(row)
 }
 reports.push([finish+' '+font+' '+set,array])
 }
 return {reports,gl:g.getError(),chars:glyphList.map(x=>x.ch+':'+Math.round(x.cov*100)).join(' ')}
});assert.equal(report.gl,0);
for(const [name,rows] of report.reports){
 const drop=Math.max(...rows.map(r=>Math.max(...r.slice(1).map((v,i)=>r[i]-v))));
 console.log(name,'top',rows.map(r=>r.at(-1)).join(' '),'largest drop',drop,name.startsWith('1')&&drop>1?JSON.stringify(rows):'');
 if(name.startsWith('1'))assert(drop<=1,name+' is not monotonic');
}
});
