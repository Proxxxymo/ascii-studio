/* Native model-space path. The model is lit and inked in one draw on the
   3D device. Do not feed this image into another screen-space glyph pass. */
const meshBounds=new WeakMap();
function meshFit(object){
 if(meshBounds.has(object))return meshBounds.get(object);
 const b=object.bounds,c=[0,1,2].map(i=>-(b[i]+b[i+3])/2),p=object.positions;
 let r2=1e-8;
 for(let i=0;i<p.length;i+=3)r2=Math.max(r2,(c[0]+p[i])**2+(c[1]+p[i+1])**2+(c[2]+p[i+2])**2);
 const fit={center:object.up==='z'?[c[0],c[2],-c[1]]:c,scale:2/Math.sqrt(r2)};
 meshBounds.set(object,fit);return fit;
}
let meshFont='';
function updateMeshAtlas(style){
  const key=style.font+'-'+style.weight;
  if(meshFont===key)return;
  const atlas=make(512,192),ctx=atlas.getContext('2d');
  ctx.fillStyle='black';ctx.fillRect(0,0,512,192);
  ctx.fillStyle=ctx.strokeStyle='white';ctx.lineWidth=Math.max(.06,style.weight*.042-.78);
  ctx.font=(style.weight>40?'bold ':'')+'30px "'+style.font+'",monospace';
  ctx.textAlign='center';ctx.textBaseline='middle';
  for(let i=0;i<95;i++){
    const c=String.fromCharCode(i+32),x=(i%16)*32+16,y=Math.floor(i/16)*32+16;
    ctx.fillText(c,x,y,29);if(style.weight>20)ctx.strokeText(c,x,y,29);
  }
  engine.setGlyphAtlas(ctx.getImageData(0,0,512,192));meshFont=key;
}
function meshGrid(style,object){
 if(object.world){
  const scale=(.46+.00831*style.detail)*[.88,1,1.12][style.mode];
  return {dims:[Math.round(1140*scale),Math.round(390*scale)],uv:true,scale};
 }
 const b=object.bounds;
 const size=Math.max(.0001,b[3]-b[0],b[4]-b[1],b[5]-b[2]);
 const count=(20+style.detail*.94)*[.79,1,1.21][style.mode];
 const ratio=1.1+style.spacing*.008;
 const uv=object.uvs&&(kind!=='file'||style.projection===2);
 const shape=uv?({knot:[6.24,.51],torus:[2.38,.83],cube:[1,1]}[kind]||[1.6,1.6]):[1/size,1/size];
 return {dims:shape.map((s,i)=>Math.max(.00001,uv?Math.round(count*s/(i?ratio:1)):count*s/(i?ratio:1))),uv:!!uv};
}
function meshCharacters(style){
 let set=chars.trim();
 if(style.set==='classic')set=".,:;_-~+i!vrscxzuo25Xk48O%BMW#@";
 const charset=Array.from({length:Math.min(set.length,32)},(_,i)=>set[Math.floor(i*set.length/Math.min(set.length,32))]).join('');
 return charset;
}
function linkedStyle(style,object){
 const {dims,uv}=meshGrid(style,object),charset=meshCharacters(style);
 return {mapping:uv?'uv':'local',strictGlyphs:true,underpaint:0,cells:dims,charset,
    glyphLock:style.lockInk/100,variation:style.variety/61,metal:style.metal/100,roughness:.72-style.metal*.005};
}
function useLocal(style){return !!model&&style.finish!==0&&(style.projection===1||style.projection===2)}
function useStage(style){return !!model&&style.finish!==0&&style.projection===3}
const finishModel=program(`#version 300 es
precision highp float;
in vec2 uv;
uniform sampler2D ink;
uniform float palette,contrast,saturation,shadows,invert,night,noiseCut,glow;
out vec4 frag;
void main(){
 vec3 lit=texture(ink,vec2(uv.x,1.-uv.y)).rgb;
 float l=dot(lit,vec3(.255,.622,.123));float v=max(lit.r,max(lit.g,lit.b));
 if(v<noiseCut){frag=vec4(0.,0.,0.,1.);return;}
 vec3 c=mix(vec3(l),lit,saturation);
 c*=pow(v,contrast-1.)*(1.+shadows*(1.-v))*mix(.84,1.47,glow);
 c=mix(c,(1.-c)*v,invert);
 c=mix(c,c*vec3(.56,.91,1.31)+vec3(.0,.06,.12)*l,night*(1.-smoothstep(.15,.55,lit.r-lit.b)));
 if(palette>.5){
   float y=dot(c,vec3(.255,.622,.123));
   vec3 tint=palette<1.5?vec3(1.):palette<2.5?vec3(.13,1.,.72):palette<3.5?vec3(.32,.68,1.):vec3(1.,.48,.105);
   c=y*mix(tint,vec3(1.),smoothstep(.52,1.,y));
 }
 frag=vec4(max(c,vec3(0.)),1.);
}`);
function renderMesh(style,opts,w,h){
 updateMeshAtlas(style);
 const {dims,uv}=meshGrid(style,model);
 sceneFrame(sampleTime,model,rot,style);
 finishModel({...opts,ink:source,night:style.finish===2?style.night/100:0},w,h);
 return uv?dims:dims.map(x=>Math.max(1,Math.round(x*Math.max(...[0,1,2].map(i=>model.bounds[3+i]-model.bounds[i])))));
}

// ---- A model in the night scene ----------------------------------------------------------------
// The whole picture is drawn with signs in one field, by material, as in the lighthouse scene.
const drawStage=makeStage(device,stageShader);
const stages=[];
const stands=new WeakMap();
// Where the model really is while it moves: a file with a skeleton often rests in another place.
function standOf(object,rig){
 const known=stands.get(object)?.[clipIndex];
 if(known)return known;
 const lo=[1e9,1e9,1e9],hi=[-1e9,-1e9,-1e9],P=object.positions,n=P.length/3,step=Math.max(1,Math.floor(n/(rig?1500:60000)));
 const put=(x,y,z)=>{const v=object.up==='z'?[x,z,-y]:[x,y,z];for(let k=0;k<3;k++){lo[k]=Math.min(lo[k],v[k]);hi[k]=Math.max(hi[k],v[k])}};
 if(rig){
  const clip=Math.min(clipIndex,rig.clips.length-1),{joints,weights}=rig.skin;
  for(let f=0;f<8;f++){
   rig.pose({clip,time:rig.clips[clip].duration*f/8});
   const palette=rig.skin.palette;
   for(let i=0;i<n;i+=step){
    let x=0,y=0,z=0;const a=P[i*3],b=P[i*3+1],c=P[i*3+2];
    for(let j=0;j<4;j++){const w=weights[i*4+j];if(!w)continue;const m=palette[joints[i*4+j]];
     x+=w*(m[0]*a+m[4]*b+m[8]*c+m[12]);y+=w*(m[1]*a+m[5]*b+m[9]*c+m[13]);z+=w*(m[2]*a+m[6]*b+m[10]*c+m[14])}
    put(x,y,z);
   }
  }
 }else for(let i=0;i<n;i+=step)put(P[i*3],P[i*3+1],P[i*3+2]);
 const wide=Math.hypot(hi[0]-lo[0],hi[2]-lo[2])/2,scale=Math.min(3.05/Math.max(1e-9,hi[1]-lo[1]),1.72/Math.max(1e-9,wide));
 const stand={scale,position:[-(lo[0]+hi[0])/2*scale,-lo[1]*scale,-(lo[2]+hi[2])/2*scale],height:(hi[1]-lo[1])*scale};
 stands.set(object,{...stands.get(object),[clipIndex]:stand});return stand;
}
function renderStage(style,w,h){
 if(layer.width!==w||layer.height!==h){layer.width=w;layer.height=h}
 const t=sampleTime,night={water:style.water*.01,wind:style.wind*.01,fog:style.fog*.001,torch:style.torch/55};
 let frame3,moon,lake=false,flies=false,lights=[],angle=t%15*2*Math.PI/15;
 if(model.world){
  frame3=model.frame(t,w/h,{ink:false,wind:night.wind,fog:night.fog,drift:style.orbit*.01,power:night.torch,progress:t*style.travel/50,
   bloom:0,exposure:.86,metal:style.metal*.01,tilt:rot.y,yaw:rot.x,zoom:Math.min(2.5,Math.max(.63,rot.zoom))});
  const sky=WEATHERS[style.weather],{flash}=sky.storm?lightning(t):{flash:0};
  frame3.sun={...frame3.sun,color:frame3.sun.color.map((c,i)=>c*.5*sky.moon+flash*[3,4.2,6][i])};
  frame3.weather={snow:sky.snow,wet:sky.wet};
  moon=frame3.sky.moonDirection;frame3.sky=undefined;
  lights=[frame3.points[0],...frame3.points.slice(2)].map(p=>p.position);
 }else{
  const stageFrame=stages[style.place]??=createStage(Ascii3D,style.place);
  const rig=modelRig(model),stand=standOf(model,rig),shape=kind!=='file',size=stand.scale*(shape?.8:1);
  if(rig)rig.pose({clip:Math.min(clipIndex,rig.clips.length-1),time:t});
  const s=stageFrame(t,w/h,{...night,yaw:rot.x,tilt:rot.y,zoom:rot.zoom,sway:shape?.12:.34,flight:style.flight,weather:style.weather});
  ({lights,angle,lake,flies}=s);frame3=s.frame;
  // Shapes of the program float and turn. A file stands on the stones.
  const root={id:'root',position:[0,STAGE_TOP+(shape?.62+.05*Math.sin(angle*2):0),0]};
  const spin=shape?{id:'spin',parent:'root',position:[0,stand.height*.4,0],rotation:[kind==='cube'?.5:.25,angle,0]}:{id:'spin',parent:'root'};
  frame3={...frame3,nodes:[...frame3.nodes,root,spin,{id:'model',parent:'spin',model,skin:rig?.skin,scale:size,
   position:shape?[stand.position[0]*.8,(stand.position[1]-stand.height/2)*.8,stand.position[2]*.8]:stand.position,
   style:{underpaint:1,surface:7,exposed:shape?0:.55,metal:style.metal*.006,roughness:.55-style.metal*.004,
    color:shape?({knot:[.62,.26,.07],torus:[.55,.07,.045],cube:[.10,.34,.42]}[kind]):[.78,.78,.80]}}]};
 }
 drawStage({camera:frame3.camera,lights,moon,angle,time:t,weather:style.weather,...night,lake,flies,draw:(camera,below)=>{
  const stats=engine.render({...frame3,camera,...(below?{sun:{...frame3.sun,shadow:false},points:frame3.points.map(p=>({...p,shadow:false}))}:{})});
  if(!below)model.stats=stats;
  return layer;
 }},w,h,frame);
}
