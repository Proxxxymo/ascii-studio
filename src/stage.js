// A flooded ruin at night, the place where an opened model stands. Real geometry with one light for all.
// Units: the water is at y = 0, a model is about three units tall.
const STAGE_TOP=.62;
const WEATHERS=[{rain:0,snow:0,cloud:0,wet:0,moon:1},{rain:.72,snow:0,cloud:.72,wet:.8,moon:.62},{rain:0,snow:1,cloud:.5,wet:0,moon:.8},{rain:1,snow:0,cloud:1,wet:1,moon:.42,storm:true}];
// Three strikes in a loop. The fork is seen for a moment, its light trembles a little longer.
function lightning(t){
 for(const [from,at] of [[2.4,-.34],[8.1,.42],[12.6,-.08]]){const d=t%15-from;if(d>=0&&d<.9)return {flash:Math.exp(-d*5.5)*(.62+.38*Math.cos(d*40)),bolt:d<.3?1-d*2:0,at}}
 return {flash:0,bolt:0,at:0};
}
// Places: 0 a flooded ruin, 1 a glade in a forest, 2 a round hall under the open sky.
function createStage(Engine,place=0){
 const {mesh3D,shapeModel}=Engine;
 let seed=4127;
 const rand=()=>(seed=seed*16807%2147483647)/2147483647,R=(a,b)=>a+(b-a)*rand();
 const builder=()=>{
  const P=[],C=[],I=[];
  return {
   vertex(p,c){P.push(...p);C.push(...c);return P.length/3-1},
   face(points,c){const at=P.length/3;points.forEach((p,i)=>{P.push(...p);C.push(...(Array.isArray(c[0])?c[i]:c))});for(let i=2;i<points.length;i++)I.push(at,at+i-1,at+i)},
   tri(a,b,c){I.push(a,b,c)},
   mesh:()=>mesh3D({positions:P,colors:C,indices:I})
  };
 };
 const shade=(c,k)=>c.map(v=>v*k),stone=[.27,.31,.36];
 // A ring of separate stones with open joints. Every stone has its own tone.
 function drum(out,[x,y,z],r0,r1,h,n,turn=0,tone=1,skip=0){
  for(let i=0;i<n;i++){
   if(rand()<skip)continue;
   const gap=.011/r1,a0=turn+i/n*2*Math.PI+gap,a1=turn+(i+1)/n*2*Math.PI-gap,k=tone*R(.62,1.25),top=y+h-R(0,.018);
   const at=(a,r,v)=>[x+Math.cos(a)*r,v,z+Math.sin(a)*r],parts=Math.max(1,Math.round((a1-a0)*r1/.22));
   for(let j=0;j<parts;j++){
    const a=a0+(a1-a0)*j/parts,b=a0+(a1-a0)*(j+1)/parts;
    out.face([at(a,r1,y),at(b,r1,y),at(b,r1,top),at(a,r1,top)],shade(stone,k));
    out.face([at(a,r1,top),at(b,r1,top),at(b,r0,top),at(a,r0,top)],shade(stone,k*1.18));
   }
   for(const a of [a0,a1])out.face([at(a,r0,y),at(a,r1,y),at(a,r1,top),at(a,r0,top)],shade(stone,k*.5));
  }
 }
 const masonry=builder();
 drum(masonry,[0,0,0],0,2.02,.30,22,0,.42);
 for(const [a,b,n] of [[0,.55,7],[.57,1.12,13],[1.14,1.74,19]])drum(masonry,[0,.30,0],a,b,STAGE_TOP-.30,n,n*.31,.56);
 const columns=[],hillocks=[];
 if(place===0){
 // Broken columns stand in the water around the back.
 columns.push(...[[-3.5,-1.9,9],[-2.1,-4.3,13],[1.5,-4.9,14],[3.9,-3.4,14],[4.4,-.4,5],[-5.6,-5.2,7]]);
 for(const [x,z,n] of columns){
  drum(masonry,[x,0,z],0,.66,.24,7,rand());
  for(let i=0;i<n;i++)drum(masonry,[x+R(-.015,.015),.24+i*.31,z+R(-.015,.015)],0,.41-i*.004,.30,9,i%2*.35,.8,i>n-2?.45:0);
  if(n>12)drum(masonry,[x,.24+n*.31,z],0,.62,.2,7,rand(),1.1);
 }
 // One arch has survived between the two tall columns on the right.
 {const [ax,az]=columns[2],[bx,bz]=columns[3],y=.24+14*.31+.2,dx=bx-ax,dz=bz-az,span=Math.hypot(dx,dz)/2,n=17;
  const ux=dx/span/2,uz=dz/span/2,at=(a,r,w)=>[(ax+bx)/2-Math.cos(a)*r*ux-uz*w,y+Math.sin(a)*r*.78,(az+bz)/2-Math.cos(a)*r*uz+ux*w];
  for(let i=0;i<n-7;i++){
   const a=(i+.05)/n*Math.PI,b=(i+.95)/n*Math.PI,r=span-.3,o=span+.22+R(-.03,.05),k=R(.7,1.25);
   for(const w of [-.27,.27])masonry.face([at(a,r,w),at(b,r,w),at(b,o,w),at(a,o,w)],shade(stone,k));
   masonry.face([at(a,r,-.27),at(b,r,-.27),at(b,r,.27),at(a,r,.27)],shade(stone,k*.6));
   masonry.face([at(a,o,-.27),at(b,o,-.27),at(b,o,.27),at(a,o,.27)],shade(stone,k*1.2));
   for(const e of [a,b])masonry.face([at(e,r,-.27),at(e,o,-.27),at(e,o,.27),at(e,r,.27)],shade(stone,k*.5));
  }}
  hillocks.push([0,0,2.75,.27],[-6.3,-3.4,2.3,.55],[6.9,-3.9,2.6,.6],[-8.6,1.2,1.9,.5],[8.4,1.4,1.7,.45],[1.2,-11,3.6,.7],[-4.6,-10,2.4,.5]);
 }
 if(place===1)hillocks.push([0,0,40,.26]);
 const RING=8.9,WALL=12.8;
 if(place===2){
  drum(masonry,[0,0,0],2.02,2.62,.2,24,.1,.5);drum(masonry,[0,0,0],2.62,3.25,.1,28,.2,.46);
  for(let r=3.27;r<WALL;r+=.95)drum(masonry,[0,-.12,0],r,r+.93,.12,Math.round(r*6.6),r,.34);
  for(let i=0;i<12;i++){
   const a=(i+.5)/12*2*Math.PI,x=Math.cos(a)*RING,z=Math.sin(a)*RING,b=(i+1.5)/12*2*Math.PI,X=Math.cos(b)*RING,Z=Math.sin(b)*RING;
   drum(masonry,[x,0,z],0,.72,.28,8,rand());
   for(let k=0;k<13;k++)drum(masonry,[x,.28+k*.33,z],0,.43,.32,9,k%2*.35,.8);
   drum(masonry,[x,4.57,z],0,.70,.24,8,rand(),1.1);
   if(i===4||i===9)continue;
   // Pointed arches join the columns, two of them have fallen.
   const span=Math.hypot(X-x,Z-z)/2,ux=(X-x)/span/2,uz=(Z-z)/span/2,at=(v,r,w)=>[(x+X)/2-Math.cos(v)*r*ux-uz*w,4.8+Math.sin(v)*r*.85,(z+Z)/2-Math.cos(v)*r*uz+ux*w];
   for(let k=0;k<13;k++){
    const v=(k+.05)/13*Math.PI,q=(k+.95)/13*Math.PI,r=span-.36,o=span+.2+R(-.03,.05),t=R(.6,1.15);
    for(const w of [-.26,.26])masonry.face([at(v,r,w),at(q,r,w),at(q,o,w),at(v,o,w)],shade(stone,t));
    masonry.face([at(v,r,-.26),at(q,r,-.26),at(q,r,.26),at(v,r,.26)],shade(stone,t*.6));
    masonry.face([at(v,o,-.26),at(q,o,-.26),at(q,o,.26),at(v,o,.26)],shade(stone,t*1.2));
   }
  }
  // The outer wall: courses of stone with a tall window behind every arch.
  for(let k=0;k<13;k++)for(let i=0;i<84;i++){
   const a=(i+k%2*.5)/84*2*Math.PI,b=a+2*Math.PI/84-.004,y=k*.5,near=((a+.0374)*12/(2*Math.PI)%1+1)%1,half=y<4?.2:.2-(y-3.5)*.09;
   if(y>.9&&y<5.4&&Math.abs(near-.5)<half||y>5.4&&rand()<(y-5.2)*.55)continue;
   const p=(v,r,u)=>[Math.cos(v)*r,u,Math.sin(v)*r],t=R(.75,1.35),top=y+.485;
   masonry.face([p(a,WALL,y),p(b,WALL,y),p(b,WALL,top),p(a,WALL,top)],shade(stone,t));
   masonry.face([p(a,WALL,top),p(b,WALL,top),p(b,WALL+.5,top),p(a,WALL+.5,top)],shade(stone,t*1.2));
   for(const v of [a,b])masonry.face([p(v,WALL,y),p(v,WALL+.5,y),p(v,WALL+.5,top),p(v,WALL,top)],shade(stone,t*.7));
  }
 }
 // Mounds of earth, their skirts end exactly at the water.
 const earth=builder();
 const height=(m,a,u)=>m[3]*(1-u**3)*(1+.18*Math.sin(a*5+m[0])*u);
 const edge=(m,a)=>m[2]*(1+.10*Math.sin(a*3+m[0])+.07*Math.sin(a*7+m[1]));
 for(const m of hillocks){
  const rings=place?26:9,n=place?90:46,ids=[];
  for(let i=0;i<=rings;i++)for(let j=0;j<n;j++){
   const a=j/n*2*Math.PI,u=i/rings,r=u*edge(m,a),k=R(.55,1.2);
   ids.push(earth.vertex([m[0]+Math.cos(a)*r,Math.max(0,height(m,a,u)+(i&&i<rings?R(-.03,.03):0)),m[1]+Math.sin(a)*r],u>.86?shade([.045,.065,.075],k):shade([.05,.12,.08],k)));
  }
  for(let i=0;i<rings;i++)for(let j=0;j<n;j++){const a=i*n+j,b=i*n+(j+1)%n;earth.tri(ids[a],ids[b],ids[a+n]);earth.tri(ids[b],ids[b+n],ids[a+n])}
 }
 const on=(m,from,to)=>{const a=R(0,2*Math.PI),u=R(from,to);return [m[0]+Math.cos(a)*u*edge(m,a),Math.max(0,height(m,a,u))-.02,m[1]+Math.sin(a)*u*edge(m,a)]};
 // A spruce: tiers of drooping, uneven branches.
 const spruce=builder();
 spruce.face([[-.03,0,0],[.03,0,0],[.012,1,0],[-.012,1,0]],[.10,.08,.06]);
 for(let i=0;i<15;i++){
  const u=i/15,y=.10+.88*u,r=.235*(1-u)**.86+.012,n=11;
  for(let j=0;j<n;j++){
   const a=(j+i*.37)/n*2*Math.PI,w=.34,l=r*R(.72,1.2),k=R(.55,1.35),p=(b,q,v)=>[Math.cos(b)*q,v,Math.sin(b)*q];
   spruce.face([p(a,.004,y+.055),p(a-w,l*.62,y-.012),p(a,l,y-.045*R(.6,1.5)),p(a+w,l*.62,y-.012)],[shade([.04,.12,.10],k),shade([.07,.22,.16],k),shade([.13,.36,.27],k),shade([.07,.22,.16],k)]);
  }
 }
 const cube=shapeModel('cube'),rock=shapeModel('icosahedron'),nodes=[];
 const add=(id,model,style,extra)=>{const node={id:'stage-'+id,model,style:{underpaint:1,roughness:.8,...style},...extra};nodes.push(node);return node};
 add('masonry',masonry.mesh(),{surface:1});
 if(hillocks.length)add('earth',earth.mesh(),{surface:2});
 const trees=[];
 if(place===0)for(const [i,n] of [[1,11],[2,13],[3,8],[4,7],[5,15],[6,8]])for(let k=0;k<n;k++){const s=R(1.7,4.6);trees.push({position:on(hillocks[i],0,.8),rotation:[R(-.03,.03),R(0,6.3),R(-.03,.03)],scale:[s*.9,s,s*.9]})}
 if(place===1)for(let k=0;k<190;k++){const s=R(3,7.2);trees.push({position:on(hillocks[0],.245,.62),rotation:[R(-.03,.03),R(0,6.3),R(-.03,.03)],scale:[s*.85,s,s*.85]})}
 if(trees.length)add('spruce',spruce.mesh(),{surface:2,instanceVariation:.35},{instances:trees,staticInstances:true,wind:{amount:.012,speed:Math.PI*.4,frequency:.7,rootY:0}});
 const blade=mesh3D({positions:[-.022,0,0,.022,0,0,-.012,.6,.05,.012,.6,.05,.0,1,.17],indices:[0,1,2,2,1,3,2,3,4],colors:[.015,.05,.03,.015,.05,.03,.05,.17,.10,.05,.17,.10,.13,.34,.20]});
 const grass=[];
 if(place===1)for(let k=0;k<6400;k++)grass.push({position:on(hillocks[0],.052,.29),rotation:[R(-.3,.3),R(0,6.3),0],scale:[1.4,R(.10,.46),1.4]});
  // Ivy hangs from the arches and climbs the columns, a little grass has broken through the floor.
 if(place===2){
  for(let k=0;k<700;k++){const a=R(0,6.3),r=R(3.3,WALL-.2);grass.push({position:[Math.cos(a)*r,0,Math.sin(a)*r],rotation:[R(-.3,.3),R(0,6.3),0],scale:[1.3,R(.06,.24),1.3]})}
  for(const i of [1,3,5,6,8,10,11])for(let k=0;k<330;k++){const a=(i+.5)/12*2*Math.PI,b=R(0,6.3),y=4.9-3.6*rand()**1.6;grass.push({position:[Math.cos(a)*RING+Math.cos(b)*.5,y,Math.sin(a)*RING+Math.sin(b)*.5],rotation:[Math.PI+R(-.5,.5),R(0,6.3),R(-.4,.4)],scale:[2.2,R(.2,.6),2.2]})}
 }
 if(place===0)hillocks.forEach((m,i)=>{for(let k=0;k<(i?620:2100);k++)grass.push({position:on(m,i?0:.70,.97),rotation:[R(-.3,.3),R(0,6.3),0],scale:[1.3,R(.10,.44),1.3]})});
 const meadow=add('grass',blade,{surface:2,instanceVariation:.6},{instances:grass,staticInstances:true,castShadow:false,wind:{amount:.2,speed:Math.PI*.8,frequency:1.2,rootY:0}});
 const boulders=[];
 if(place===0)for(let k=0;k<46;k++){const m=hillocks[k%7],p=on(m,.82,1.04);boulders.push({position:[p[0],.03,p[2]],rotation:[R(0,3),R(0,3),R(0,3)],scale:[R(.07,.27),R(.07,.2),R(.07,.27)]})}
 if(place===1){
  // A ring of standing stones, older than the forest.
  for(let k=0;k<13;k++){const a=(k+.35)/13*2*Math.PI,h=R(1.2,2.3);if(k===8)continue;boulders.push({position:[Math.cos(a)*9.6,h*.62,Math.sin(a)*9.6],rotation:[R(-.12,.12),R(0,6),R(-.14,.14)],scale:[R(.45,.7),h,R(.3,.45)]})}
  for(let k=0;k<40;k++){const p=on(hillocks[0],.06,.24);boulders.push({position:[p[0],.24,p[2]],rotation:[R(0,3),R(0,3),R(0,3)],scale:[R(.06,.24),R(.06,.16),R(.06,.24)]})}
  const caps=[],stems=[];
  for(let k=0;k<13;k++){const c=on(hillocks[0],.062,.17);for(let j=0;j<5;j++){const x=c[0]+R(-.3,.3),z=c[2]+R(-.3,.3),h=R(.08,.24);caps.push({position:[x,.24+h,z],scale:[h*.34,h*.2,h*.34]});stems.push({position:[x,.24+h*.5,z],scale:[h*.07,h*.5,h*.07]})}}
  add('caps',rock,{surface:8,color:[.1,.5,.45],emissive:[.03,.40,.33]},{instances:caps,staticInstances:true,castShadow:false});
  add('stems',cube,{surface:1,color:[.3,.4,.4]},{instances:stems,staticInstances:true,castShadow:false});
 }
 if(place===2)for(let k=0;k<34;k++){const a=R(0,6.3),r=R(9.6,12.4);boulders.push({position:[Math.cos(a)*r,.06,Math.sin(a)*r],rotation:[R(0,3),R(0,3),R(0,3)],scale:[R(.1,.4),R(.08,.26),R(.1,.36)]})}
 add('boulders',rock,{surface:1,color:[.12,.15,.18],instanceVariation:.5},{instances:boulders,staticInstances:true});
 // Lanterns: two on posts, two on the columns, and paper ones that drift over the water.
 const posts=[[1.72,1.26,1.32],[-1.86,1.10,.98]],hung=[[[-3.5,3.24,-1.9],[4.4,2.0,-.4]],[[-4.1,1.5,-3.0],[4.3,1.3,-2.6]],[[-4.45,2.4,-6.9],[4.45,2.4,-6.9]]][place],frames=[];
 for(const [x,y,z] of posts)frames.push({position:[x,y*.5,z],scale:[.028,y*.5,.028]});
 // Where no column carries a lantern it has its own post.
 if(place)for(const [x,y,z] of hung)frames.push({position:[x,y*.5,z],scale:[.035,y*.5,.035]});
 for(const [x,y,z] of [...posts,...hung])for(const v of [-.15,.17])frames.push({position:[x,y+v,z],scale:[.1,.022,.1]});
 add('iron',cube,{surface:7,color:[.17,.12,.09]},{instances:frames,staticInstances:true,castShadow:false});
 // Eight sides, a little narrower at both ends.
 const paper=builder();
 for(let j=0;j<8;j++)for(const [y0,r0,y1,r1] of [[-1,.62,-.5,1],[-.5,1,.5,1],[.5,1,1,.62]]){const p=(i,r,y)=>[Math.cos(i*Math.PI/4)*r,y,Math.sin(i*Math.PI/4)*r];paper.face([p(j,r0,y0),p(j+1,r0,y0),p(j+1,r1,y1),p(j,r1,y1)],[1,1,1])}
 const lantern=paper.mesh();
 const flames=add('flames',lantern,{surface:4,color:[1,.5,.1],emissive:[2.6,.95,.13]},{instances:[],castShadow:false});
 if(place===2){
  // Candles on the steps.
  const wax=[],lights=[];
  for(let k=0;k<58;k++){const a=R(0,6.3),step=k%3,r=[1.88,2.34,2.95][step]+R(-.1,.1),y=[.3,.2,.1][step],h=R(.05,.17);wax.push({position:[Math.cos(a)*r,y+h,Math.sin(a)*r],scale:[.035,h,.035]});lights.push({position:[Math.cos(a)*r,y+h*2+.05,Math.sin(a)*r],scale:[.026,.06,.026]})}
  add('wax',lantern,{surface:1,color:[.55,.47,.36]},{instances:wax,staticInstances:true});
  add('candles',lantern,{surface:4,color:[1,.5,.1],emissive:[2.6,1.05,.18]},{instances:lights,staticInstances:true,castShadow:false});
 }
 // Paper lanterns: on the water, between the trees, on chains under the arches.
 const floats=[[[-2.9,2.1,.7,.13],[3.5,1.7,2.1,.13],[-4.6,-.3,3.9,.13],[2.5,-7.4,5.2,.13]],
  [[-3.3,1.0,.7,1.0],[3.4,.4,2.1,1.5],[-2.4,-3.6,3.9,1.9],[2.6,-5.4,5.2,1.2]],
  [8,9,7,11].map((i,k)=>[Math.cos(i*Math.PI/6)*RING,Math.sin(i*Math.PI/6)*RING,k*1.7,4.5])][place],swing=[.35,.35,.07][place];
 const chains=place===2?add('chains',cube,{surface:7,color:[.17,.12,.09]},{instances:[],castShadow:false}):null;
 return function stageFrame(t,aspect,{yaw=0,tilt=0,zoom=1,wind=.6,torch=1,fog=.04,sway=1,flight=0,weather=0}={}){
  const angle=t%15*2*Math.PI/15,flicker=i=>1+.06*Math.sin(angle*21+i*2.1)+.05*Math.sin(angle*34+i);
  const drift=floats.map(([x,z,k,y])=>[x+swing*Math.sin(angle+k),y+(place===1?.12:.015)*Math.sin(angle*(place===1?2:4)+k),z+swing*.7*Math.cos(angle+k*2)]);
  if(chains)chains.instances=drift.map(([x,y,z])=>({position:[x,y+1.1,z],scale:[.014,1,.014]}));
  const lights=[...posts,...hung,...drift];
  flames.instances=lights.map((position,i)=>({position,rotation:[0,i<4?0:angle+i,0],scale:i<4?[.062,.115,.062]:[.09,.11,.09]}));
  meadow.wind={...meadow.wind,amount:.42*wind};
  // Ready camera moves. Every one of them ends where it began.
  const ease=.5-.5*Math.cos(angle),move=[{turn:sway*Math.sin(angle)},{turn:angle},{turn:.16*Math.sin(angle),near:1+.75*ease,rise:-.03*ease},{turn:.5*Math.sin(angle),near:1-.18*(1-ease),rise:.72*(1-ease)},{}][flight];
  const turn=(move.turn??0)-yaw-.05,far=Math.min(26,Math.max(3.4,7.7/Math.min(1,aspect*.92)/zoom/(move.near??1)));
  const rise=Math.max(-.045,Math.min(1.25,.045+tilt+(move.rise??0))),target=[0,1.98,0],sky=WEATHERS[weather],{flash}=sky.storm?lightning(t):{flash:0};
  const eye=[Math.sin(turn)*Math.cos(rise)*far,Math.max(.35,1.98+Math.sin(rise)*far),Math.cos(turn)*Math.cos(rise)*far];
  const warm=(k,i)=>[k*torch*flicker(i),k*.42*torch*flicker(i),k*.105*torch*flicker(i)];
  const camera={eye,target,fov:.84,near:.1,far:90};
  return {
   lights,angle,lake:place===0,flies:place!==2,
   frame:{time:t,camera,nodes,exposure:1.05,fog:fog*.5,background:[.055,.105,.15].map((v,i)=>v+flash*[.10,.14,.2][i]),ambient:[.022,.042,.072].map(v=>v*(place===2?2.1:1)*(1+flash*5)),
    weather:{snow:sky.snow,wet:sky.wet},clearing:{eye,target,radius:2,floor:.8},
    sun:{direction:[-.62,.78,-.66],color:[1.0,1.6,2.65].map((v,i)=>v*sky.moon+flash*[5.5,7.5,11][i]),span:[15,18,27][place],bias:.0012},
    points:[{position:[posts[0][0],posts[0][1]+.25,posts[0][2]+.55],color:warm(7.4,0),range:5.5,shadow:true},
     {position:[posts[1][0],posts[1][1]+.2,posts[1][2]+.4],color:warm(3.4,1),range:5},
     ...hung.map(([x,y,z],i)=>({position:[x*.9,y,z+(place?.9:.5)],color:warm(4,i+2),range:4.5})),
     ...drift.slice(0,3).map(([x,y,z],i)=>({position:[x,y+.35,z],color:warm(place===2?5:1.8,i+4),range:place===2?6:3})),
     // Moonlight scattered by the mist, from the side of the camera. It keeps the shadow side of the model readable.
     {position:[eye[0]*.9-2.6,eye[1]+2.6,eye[2]*.9],color:[1.5,2.5,3.9],range:19}]},
  };
 };
}
// Turns the drawn geometry into a whole night: sky, mountains, water with reflections, mist and halos.
// The alpha of the result is the number of the material, as in the lighthouse scene.
function makeStage(device,shader){
 const {texture,program}=device,mirror=texture(11),paint=program(shader);
 const MOON=[-.44,.235,-.87];
 const unit=v=>{const l=Math.hypot(...v);return v.map(x=>x/l)},cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
 return function compose({draw,camera,lights,moon=MOON,angle,time=0,weather=0,water,wind,fog,torch,lake,flies=lake},w,h,target){
  const {eye,target:to,fov}=camera;
  // The reflection is the same scene seen from under the water.
  if(lake)mirror.upload(draw({...camera,eye:[eye[0],-eye[1],eye[2]],target:[to[0],-to[1],to[2]]},true));
  source.upload(draw(camera,false));
  const ahead=unit(to.map((v,i)=>v-eye[i])),right=unit(cross(ahead,[0,1,0])),up=cross(right,ahead);
  target.resize(w,h);
  const spots=Object.fromEntries(Array.from({length:8},(_,i)=>['lamp'+i,lights[i]??[0,-99,0]]));
  const {rain,cloud,storm}=WEATHERS[weather],{flash,bolt,at}=storm?lightning(time):{flash:0,bolt:0,at:0};
  // A strike is always somewhere ahead, but it does not follow the camera.
  const boltAt=Math.round(Math.atan2(ahead[0],-ahead[2])/.6)*.6+at;
  paint({rain,cloud,flash,bolt,boltAt,flies:+flies,scene:source,mirror,moon:unit(moon),eye,ahead,right,up,lens:Math.tan(fov/2),aspect:w/h,angle,water,wind,fog,torch,lake:+lake,...spots},w,h,target.fbo);
 };
}
