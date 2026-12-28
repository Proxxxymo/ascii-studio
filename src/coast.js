/* Original coastal diorama. Painted geometry and a separate material/depth map
   are sampled only to decide which symbols to draw. Units are 1/1000 of height. */
function coastGeometry(){
 const color=make(2400,1600),surface=make(2400,1600);
 const a=color.getContext('2d'),m=surface.getContext('2d');
 for(const c of [a,m]){c.translate(400,300);c.lineJoin='round';c.lineCap='round'}
 let state=763301;
 const rand=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296);
 const R=(lo,hi)=>lo+(hi-lo)*rand(),pick=xs=>xs[Math.floor(rand()*xs.length)];
 const rgb=(r,g,b)=>'rgb('+Math.round(r)+','+Math.round(g)+','+Math.round(b)+')';
 const tint=(c,k)=>rgb(c[0]*k,c[1]*k,c[2]*k);
 const path=(pts,close=true)=>{
  const p=new Path2D();p.moveTo(pts[0],pts[1]);for(let i=2;i<pts.length;i+=2)p.lineTo(pts[i],pts[i+1]);
  if(close)p.closePath();return p
 };
 let depth=140;
 function mark(p,c,kind,weight=0,light=0){
  a.fillStyle=a.strokeStyle=c;
  m.fillStyle=m.strokeStyle=rgb(kind*16,depth,light);
  if(weight){a.lineWidth=m.lineWidth=weight;a.stroke(p);m.stroke(p)}
  else{a.fill(p);m.fill(p)}
 }
 function poly(pts,c,k=1,l=0){mark(path(pts),c,k,0,l)}
 function line(pts,c,w=2,k=1,l=0){mark(path(pts,false),c,k,w,l)}
 function rect(x,y,w,h,c,k=1,l=0){const p=new Path2D();p.rect(x,y,w,h);mark(p,c,k,0,l)}
 function disk(x,y,r,c,k=1,l=0){const p=new Path2D();p.arc(x,y,r,0,Math.PI*2);mark(p,c,k,0,l)}
 function pine(x,y,h,tone,lean=0){
   const t=x+lean;
   line([x,y,t,y-h],tint([22,31,37],tone),Math.max(1,h*.024),1);
   const count=9+Math.floor(h*.022);
   for(let i=0;i<count;i++){
    const u=(i+.45)/count,b=y-h+h*u*.87,cen=t-lean*u,spread=h*(.014+.20*u)*R(.75,1.1);
    for(const dir of [-1,1]){
     const w=spread*dir*R(.7,1.2),end=b+Math.abs(w)*R(.34,.88);
     const pts=[cen-dir*h*.009,b-h*.082];
     for(let j=1;j<=6;j++){
      const v=j/6;pts.push(cen+w*v,b+(end-b)*v-h*R(.015,.07)*(1.-v*.48));
     }
     pts.push(cen+w*1.08,end-h*.025);
     for(let j=5;j>=0;j--){
      const v=j/6;pts.push(cen+w*v,b+(end-b)*v+h*R(.004,.06));
     }
     poly(pts,tint(dir===1?[24,53,56]:[13,32,40],tone*R(.52,1.26)),2);
     if(h>115)for(let j=0;j<14;j++){
      const v=R(.13,.96),X=cen+w*v,Y=b+(end-b)*v;
      line([X,Y,X+w*.22,Y+R(-h*.065,h*.055)],tint([45,88,84],tone*R(.22,1.02)),R(.8,2.7),2)
     }
    }
   }
 }
 function cliff(x,y,w,h,n){
   const slope=R(-18,10);
   for(let i=0;i<n;i++){
     const x0=x+w*i/n,d=w/n*R(.88,1.7),v=(i/n-.5)*2;
     const y0=y+h*.32*v*v+R(-13,10);
     const v1=R(.17,.43),v2=R(.51,.89),c=R(.6,1.25);
     poly([x0,y0+12,x0+d*v1,y0,x0+d*.95,y0+8,x0+d,y+h*.54,x0+d*.75+slope,y+h,x0+slope,y+h-5,x0-d*.12,y0+60],tint([15,23,39],c));
     poly([x0,y0+12,x0+d*v1,y0,x0+d*v2,y0+11,x0+d*v1,y0+60,x0+slope*.5,y+h*.8,x0-d*.12,y0+60],tint([54,72,89],c));
     poly([x0,y0+12,x0+d*v1,y0,x0+d*.93,y0+7,x0+d*.66,y0+14],tint([91,116,124],c));
     for(let j=0;j<6;j++){
      const X=x0+d*R(.06,.98),Y=y0+R(.04,.5)*h;
      line([X,Y,X-3,Y+h*.1,X+slope*.27,Y+h*R(.13,.28)],tint([22,35,48],R(.35,2)),R(.8,3))
     }
   }
 }
 function windowAt(x,y,w,h,on){
  rect(x-1,y-2,w+2,h+4,'#080e1a');
  if(on){
   rect(x-1,y-2,w+2,h+4,'#ffa54e',4,194);rect(x+.22*w,y+.22*h,.5*w,.65*h,'#ffe4a8',4,255);
   if(w>7)line([x+w*.48,y,x+w*.48,y+h],'#803621',1.7,1)
  }
  rect(x-2,y+h,w+4,2,on?'#ae6730':'#485767')
 }
 function house(x,y,w,h){
   const b=y-h,offset=w*.18;
   rect(x,b,w,h,'#38384a');rect(x+offset,b,w-offset,h,'#192336');
   poly([x-6,b+3,x+w*.28,b-w*.47,x+w*.80,b-w*.47,x+w+6,b+3],'#13192a',13);
   poly([x-6,b+3,x+w*.28,b-w*.47,x+w*.5,b+3],'#4b5364',13);
   line([x-6,b+3,x+w*.28,b-w*.47,x+w*.8,b-w*.47],'#98a9af',2,13);
   line([x+w*.14,b-w*.22,x+w*.14,b-w*.61],'#2d3646',w*.085);
   for(let i=0;i<3;i++)windowAt(x+w*(.09+i*.32),b+6,w*.12,h*.31,rand()>.21);
 }
 // Distant pines on a fractured basalt promontory.
 depth=188;
 for(let i=0;i<68;i++){
   const x=R(896,1490),y=523+Math.abs(1100-x)*.35+R(-12,10);
   pine(x,y,R(45,180)*(1.-Math.abs(x-1140)*.0015),R(.67,1.33),R(-20,10));
 }
 depth=159;
 cliff(835,516,604,183,25);
 cliff(920,471,365,164,18);
 for(let i=0;i<16;i++){
   const x=R(910,1300);
   house(x,525+Math.abs(1100-x)*.27,R(25,63),R(27,62));
 }
 for(let i=0;i<11;i++)pine(R(1170,1330),R(503,589),R(89,210),R(.54,.89),R(-13,11));
 // Tapered stone tower. Each brick gets its own illumination and mortar.
 depth=143;
 const tx=1081,ty=229;
 const open=ty+39,foot=515;
 poly([tx-39,open,tx+39,open,tx+66,foot,tx-66,foot],'#151c2d');
 for(let i=0;i<22;i++){
   const y=open+i*11,w=37+i*1.28;
   const n=7,off=(i%2)*.5;
   for(let j=0;j<=n;j++){
     const v=Math.max(0,(j-off)/n),v2=Math.min(1,(j+1-off)/n);
     if(v2<=v)continue;
     const bx=tx-w*Math.cos(v*Math.PI),end=tx-w*Math.cos(v2*Math.PI);
     const light=(.3+.74*Math.max(0,Math.cos((v-.14)*3.3))+.29*Math.pow(Math.abs(v*2-1),5))*R(.86,1.14);
     rect(bx,y,end-bx-.45,10.4,tint([121,134,144],light));
     line([bx,y+.5,end-1,y+.5],tint([155,172,174],light),.8)
   }
 }
 for(const i of [1,8,15,21]){
  const y=open+i*11,w=41+i*1.28;
  rect(tx-w,y,w*2,6,'#191a2b');rect(tx-w,y,w*1.1,2.7,'#8997a2')
 }
 for(let i=0;i<4;i++)windowAt(tx-20+i%2*22,open+28+i*51,9,21,i%2===0);
 for(const dir of [-1,1])line([tx+dir*37,open,tx+dir*62,foot],dir<0?'#9aafba':'#526273',4);
 rect(tx-55,ty+28,110,12,'#332331');
 rect(tx-53,ty+28,106,4,'#db935a',7);
 rect(tx-39,ty-22,78,50,'#c55820',4,185);
 rect(tx-32,ty-20,64,43,'#ffb851',4,254);
 for(let i=-2;i<3;i++)line([tx+i*19,ty-24,tx+i*19,ty+25],'#382632',3,7);
 disk(tx,ty,13,'#fffada',8,255);
 for(let i=-6;i<=6;i++)line([tx+i*9,ty+5,tx+i*9,ty+28],'#3a2f34',2,7);
 for(const y of [5,23])line([tx-56,ty+y,tx+56,ty+y],'#442a25',2.4,7);
 poly([tx-53,ty-22,tx-25,ty-44,tx-6,ty-81,tx+6,ty-81,tx+25,ty-44,tx+53,ty-22],'#121827',13);
 poly([tx-53,ty-22,tx-25,ty-44,tx-5,ty-81,tx-12,ty-42,tx-20,ty-22],'#52677a',13);
 for(let i=-2;i<=2;i++)line([tx+i*23,ty-23,tx+i*11,ty-43,tx,ty-85],i<0?'#a2bac5':'#3e4d66',2,7);
 line([tx-51,ty-22,tx+51,ty-22],'#bf804b',3,7);
 line([tx,ty-72,tx,ty-121],'#8797ad',3,7);
 disk(tx,ty-103,4,'#efc697',8);
 poly([tx-1,ty-121,tx-37,ty-127,tx-66,ty-115,tx-96,ty-117,tx-60,ty-99,tx-35,ty-108,tx-1,ty-103],'#c34236',5);
 for(let i=0;i<5;i++)house(965+i*43,541+R(-8,8),R(43,68),R(24,56));
 for(let i=0;i<8;i++)pine(R(925,1260),520+R(10,95),R(36,105),R(.62,1.53),R(-9,6));
 // Ruined stone viaduct, arch silhouettes open to the lake.
 depth=114;
 for(let i=0;i<4;i++){
   let x=653+100*i,Y=685-i*32;
   const ramp=j=>Y-j*.32;
   for(let j=0;j<100;j+=5){
    const arch=Math.sqrt(Math.max(0,43*43-(j-50)*(j-50)));
    const h=arch>0?76-arch:154;
    rect(x+j,ramp(j),5.4,h,tint([67,83,98],R(.80,1.2)));
    if(arch>0)rect(x+j,ramp(j)+h-11,5.5,9,'#94a1a1');
   }
   for(let j=0;j<100;j+=12)line([x+j,ramp(j)-3,x+j+11,ramp(j+11)-3],tint([156,170,174],R(.72,1.2)),9,1);
   rect(x-5,Y-35,12,39,'#555966',1);
   rect(x-7,Y-35,16,5,'#b8956a',1);
   disk(x+1,Y-43,6,'#ffe493',4,255);
   line([x,Y-30,x+27,Y-25,x+52,Y-31,x+100,Y-59],'#958273',2,7);
   for(let j=0;j<7;j++){
    const u=x+j*14;
    rect(u,Y-j*4.5+9,13,3,'#151927');
   }
 }
 // The far shore and the lower frame are separate stands with their own scale.
 depth=108;
 for(let i=0;i<34;i++){
   const x=R(1280,2020);
   pine(x,660+R(-10,120),R(90,390),R(.32,.98),R(-25,22));
 }
 cliff(1240,678,800,230,31);
 depth=62;
 for(let i=0;i<42;i++){
   const x=R(-260,381);
   pine(x,725+R(-100,30),R(180,530)-(x*.16),R(.56,1.17),R(-32,27));
 }
 // Moor and a stair of worn slate.
 cliff(-246,701,1020,447,32);
 poly([-400,560,120,569,318,661,496,713,627,704,714,743,692,795,626,863,510,972,406,1300,-400,1300],'#152727',2);
 function edge(y){return 717-(y-746)*.83-5*Math.sin(y*.08)}
 for(let i=0;i<2700;i++){
   let x=R(-70,744),y=R(670,1083);
   if(x>edge(y)||y<612+.18*x)continue;
   const h=R(4,32)*(y/910);
   const shade=(.53+.42*Math.sin(x*.022+y*.039)+.24*Math.cos(x*.056-y*.036))*R(.45,1.45);
   line([x,y,x+R(-5,7),y-h],tint([48,104,82],shade),R(1.1,4.2),2);
   if(rand()>.944)disk(x,y-h,1.9,tint([255,221,153],R(.45,1.)),8);
 }
 for(let i=0;i<21;i++){
   const y=723+12*i+.61*i*i,x=615-(y-723)*.92-62*Math.sin(i*.22),w=98+i*8;
   poly([x-w*.5,y,x+w*.49,y-3,x+w*.55,y+22,x-w*.62,y+28],'#131d28');
   for(let j=0;j<4;j++){
    const x0=x+w*(-.5+j*.25);const u=y+R(-4,3);
    poly([x0,u,x0+w*.23,u-1,x0+w*.26,u+8+i*.58,x0-6,u+10+i*.58],tint([79,91,101],R(.43,1.21)));
    line([x0,u,x0+w*.23,u-1],tint([134,153,149],R(.48,1.2)),R(1.3,3.8));
   }
 }
 for(const x of [98,180,244])pine(x,842+R(0,80),R(426,730),R(.59,.86),R(-38,24));
 depth=36;
 for(let i=0;i<26;i++){
   const x=R(1230,1900);
   pine(x,1050+R(-30,60),R(180,542),R(.54,1.23),R(-48,11))
 }
 for(let i=0;i<18;i++)pine(R(1390,1870),955+R(-35,80),R(512,930),R(.37,.73),R(-46,5));
 for(let i=0;i<12;i++)pine(R(-135,122),921,R(627,1129),R(.46,.79),R(-64,49));
 // A solitary signal keeper, facing the tower.
 depth=24;
 const X=584,Y=754;
 function part(v,c,k=7){poly(v.map((a,i)=>a+(i%2?Y:X)),c,k)}
 function trim(v,c,w,k=7){line(v.map((a,i)=>a+(i%2?Y:X)),c,w,k)}
 part([-18,-62,0,-61,-6,1,-29,3,-30,-7,-19,-13],'#0a0c1a');
 part([4,-62,19,-64,20,-13,36,-4,36,0,7,1],'#111525');
 trim([18,-41,18,-10,32,-4],'#c38441',3);
 trim([-34,-97,-80,1],'#9fb5bc',5);
 trim([-26,-102,-71,-4],'#141b25',4);
 trim([-54,-96,-19,-82],'#d4b28b',4);
 part([-27,-122,0,-144,26,-128,24,-65,38,-34,-35,-42,-23,-76],'#1b2432');
 part([9,-119,26,-124,43,-101,57,-113,61,-108,45,-84,27,-88,15,-97],'#765236');
 trim([18,-127,29,-116,45,-101,58,-112],'#ffce87',5);
 trim([22,-91,30,-60,36,-37],'#d28346',3);
 for(let j=0;j<6;j++)trim([3,-93+j*7,27,-92+j*7],'#747370',2.1);
 // Red cloth hanging from the shoulders and blowing towards the headland.
 part([-28,-123,-4,-137,19,-125,8,-92,2,-47,-31,-35,-50,-46,-87,-37,-109,-47,-66,-68,-37,-96],'#5b1425',5);
 part([-30,-124,5,-126,-4,-87,-24,-53,-54,-68,-100,-48,-65,-79],'#ae2028',5);
 part([-25,-122,-1,-117,-19,-92,-48,-78,-72,-66],'#e3412c',5);
 trim([-106,-46,-82,-42,-50,-53,-30,-42,0,-53],'#efac51',2,5);
 trim([-86,-64,-39,-82,-19,-103],'#701221',4,5);
 part([-17,-140,-13,-158,2,-165,15,-154,19,-134,6,-122,-21,-129],'#191e2a');
 trim([-17,-142,-11,-158,3,-163,14,-154,18,-138],'#a2b7c3',4);
 trim([14,-155,17,-145,20,-143,15,-131],'#eeb362',3);
 part([7,-131,19,-130,30,-121,31,-106,16,-108,6,-112],'#a2753d');
 trim([7,-129,19,-128,29,-117],'#ffe8ba',3.3);
 trim([6,-115,18,-110,28,-111],'#ffce87',2.4);
 trim([-24,-128,-9,-124,12,-126],'#fa502d',7,5);
 trim([57,-111,70,-111,71,-144],'#d89950',4);
 trim([58,-148,71,-161,85,-148],'#ebc98e',3);
 rect(X+59,Y-149,24,30,'#ef6f19',4,255);
 rect(X+65,Y-145,12,22,'#fff3bb',8,255);
 trim([58,-149,83,-149],'#241826',4);
 trim([59,-119,83,-119],'#62311c',4);
 return {color,surface}
}
function makeCoast(device,shader){
 const {texture,program,g}=device;
 const island=texture(11),surfaces=texture(12,g.NEAREST),paintCoast=program(shader);
 let ready=false;
 return function coastFrame(t,width,height,style,target){
   if(!ready){
     const geometry=coastGeometry();
     island.upload(geometry.color);surfaces.upload(geometry.surface);
     ready=true;
   }
   const scale=Math.min(1,1980/Math.max(width,height)),w=Math.round(width*scale),h=Math.round(height*scale);
   target.resize(w,h);
   paintCoast({island,surfaces,angle:(t%15)*2*Math.PI/15,aspect:width/height,
     wind:style.wind*.01,water:style.water*.01,beacon:style.beacon*.015},w,h,target.fbo);
 };
}
