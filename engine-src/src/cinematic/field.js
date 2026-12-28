import {make} from './device.js';
/* A material can come from the scene's discrete surface channel or from
   local color and structure. No frame or photograph feeds the paint pass. */
const surfaceFamilies = [
  '',                                     // 0 measured optical ramp
  ".,:;=+~^rxvcoznuksap0QO89&%HM#",       // 1 stone
  "'.,:;!/|\\ilvtxyYTXVwW",            // 2 foliage
  ".,:_-~=+rcszxoaO%8",                  // 3 ripples
  ".':!;|/\\^+txiYk*X%&#@",           // 4 sparks
  ".,:;/|i!vszxXyYHNM",                  // 5 cloth
  ".,'~:-;+=irxocauznspAEO8&",           // 6 fog, sky
  ".:-;+*()csoC38&%@#",                  // 7 metal
  ".:+x*oO08@#",                          // 8 point light
  "._-~=:;+zZx",                          // 9 horizontal
  "':!i|lIt1H",                           // 10 vertical
  ".,/!rvxXY",                            // 11 rising
  ".,\\!ivxXy",                       // 12 falling
  ".,:;=x/\\vVAXhHM#",               // 13 roof
];
function makeSurface(device){
  const {g,program,texture}=device;
  const layout=texture(8,g.NEAREST),lookup=texture(9,g.NEAREST),history=texture(10,g.NEAREST);
  const placeholder=make(1,1);
  history.upload(placeholder);
  const layoutHistory=texture(11,g.NEAREST);
  layoutHistory.upload(placeholder);
  let fonts=null,historyKey='',previousTime=-10,ceiling=1;
  function updateTable(glyphs){
    if(fonts===glyphs)return;
    const table=new Uint8Array(256*(surfaceFamilies.length+2)*4);
    const all=glyphs.map(({ch,cov},id)=>({ch,cov,id})).filter(x=>x.ch!==' ');
    if(!all.length)throw Error('Нужны видимые знаки');
    const peak=Math.max(.08,all.at(-1).cov);
    surfaceFamilies.forEach((family,k)=>{
      let group=all.filter(x=>family.includes(x.ch));
      if(group.length<3)group=all;
      const total=group.length;
      const scores=group.map((x,i)=>.67*(i+.5)/total+.33*x.cov/Math.max(.03,group.at(-1).cov));
      let j=0;
      for(let t=0;t<256;t++){
        while(j+1<total&&t/255>(scores[j]+scores[j+1])*.5)j++;
        const a=group[j],pos=4*(t+k*256);
        table[pos]=a.id;table[pos+1]=Math.round(255*a.cov/peak);
        table[pos+2]=Math.round(255*a.cov);table[pos+3]=255;
      }
    });
    glyphs.forEach(({coverage,form},id)=>{
      table.set(coverage,4*(256*14+id));
      table.set(form,4*(256*15+id));
    });
    lookup.bind();
    g.texImage2D(g.TEXTURE_2D,0,g.RGBA,256,surfaceFamilies.length+2,0,g.RGBA,g.UNSIGNED_BYTE,table);
    // Brightest level this alphabet can print with its heavier signs. Exposure is
    // fitted below it, so highlights keep rising instead of clipping glyph by glyph.
    const heavy=glyphs.map(x=>x.coverage[2]/255).sort((a,b)=>a-b);
    ceiling=heavy[Math.floor((heavy.length-1)*.88)];
    fonts=glyphs;
    historyKey='';
  }
  const header=`#version 300 es
precision highp float;
precision highp int;
in vec2 uv;
out vec4 frag;
float lum(vec3 c){return dot(c,vec3(.255,.622,.123));}
float hash(vec2 p){
 vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
 q+=dot(q,q.yzx+33.33);
 return fract((q.x+q.y)*q.z);
}
uniform vec2 grid;
uniform float time,tagged,structure,adaptive,wind,water,night;
`;
  // Analyze each parent once. All four children must agree about subdivision.
  const analyze=program(header+`
uniform sampler2D frame,layoutHistory;
uniform float scale,hold,coarse;
vec2 slope(vec2 p,vec2 unit,float lod){
 return vec2(lum(textureLod(frame,p+vec2(unit.x,0),lod).rgb)-lum(textureLod(frame,p-vec2(unit.x,0),lod).rgb),
             lum(textureLod(frame,p+vec2(0,unit.y),lod).rgb)-lum(textureLod(frame,p-vec2(0,unit.y),lod).rgb));
}
void main(){
 vec2 unit=.35/grid;
 float lod=max(0.,log2(float(textureSize(frame,0).x)/grid.x/3.));
 vec4 m=textureLod(frame,uv,0.);
 vec3 center=textureLod(frame,uv,lod).rgb;
 float l=lum(textureLod(frame,uv-vec2(unit.x,0),lod).rgb);
 float r=lum(textureLod(frame,uv+vec2(unit.x,0),lod).rgb);
 float u=lum(textureLod(frame,uv+vec2(0,unit.y),lod).rgb);
 float d=lum(textureLod(frame,uv-vec2(0,unit.y),lod).rgb);
 vec2 grad=vec2(r-l,u-d);
 float ridge=abs(lum(center)-(l+r+u+d)*.25);
 float energy=max(length(grad),ridge*2.);
 vec3 c=center;
 int kind=0;
 if(tagged>.5){kind=int(round(m.a*255.)); if(kind>13)kind=0;}
 else {
   float mx=max(c.r,max(c.g,c.b));
   if(c.g>c.r*1.14&&c.g>c.b*1.035&&c.g>.075)kind=2;
   else if(c.b>c.r*1.23&&c.g>c.r*1.10&&abs(grad.y)>abs(grad.x)*1.65&&uv.y<.56)kind=3;
   else if(c.r>.79&&c.r>c.g*1.32&&c.b<c.g*.55)kind=4;
   else if(c.r>.26&&c.r>c.g*1.6&&c.r>c.b*1.25)kind=5;
   else if(mx-min(c.r,min(c.g,c.b))<.055&&energy>.13)kind=1;
   else if(c.b>c.r*1.20&&energy<.042)kind=6;
 }
 float detail=energy;
 if(tagged>.5&&(kind==8||coarse<.5&&(kind==7||kind==5)))detail=max(detail,.50);
 if(tagged<.5&&detail>.03){
   // Small signs belong to contours and isolated features such as eyes. Sand,
   // foliage and sensor noise have the same contrast everywhere and no direction.
   vec3 tensor=vec3(0.);float around=0.;
   for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
     vec2 s=slope(uv+vec2(x,y)*1.7/grid,unit,lod);
     tensor+=vec3(s.x*s.x,s.y*s.y,s.x*s.y);around+=length(s)/9.;
   }
   float aligned=length(vec2(tensor.x-tensor.y,2.*tensor.z))/max(1e-5,tensor.x+tensor.y);
   float isolated=smoothstep(1.05,2.1,energy/max(.004,around));
   detail*=mix(.30,1.,max(smoothstep(.34,.72,aligned),isolated));
 }
 float threshold=mix(.43,.025,pow(adaptive,.72));
 // Hysteresis. A cell near the limit does not flip between one and four signs.
 if(hold>.0)threshold*=texture(layoutHistory,uv).r>.5?1.-.34*hold:1.+.22*hold;
 float tile=step(threshold,detail)*step(.002,adaptive)*step(1.5,scale);
 float tangent=length(grad)>.002?atan(grad.x,-grad.y):0.;
 tangent=mod(tangent+1.57079633,3.14159265)/3.14159265;
 frag=vec4(tile,float(kind)/255.,tangent,clamp(energy*2.,0.,1.));
}`);
  const select=program(header+`
uniform sampler2D frame,layoutMap,lookup,focusTexture,faceTexture,history,descriptors;
uniform float palette,exposure,saturation,contrast,shadows,invert,noiseCut,glow,edges,variety;
uniform float isStill,focus,bgLevel,softness,localContrast,highlights,boost,feather,threshold,portrait,features;
uniform float stability,scale,relief,level,glyphTotal;
vec3 tone(vec3 c){
 c=clamp((c-.35)*contrast+.35,0.,1.);
 c=clamp(c*exposure+shadows*sqrt(c)*(1.-c),0.,1.);
 c=mix(c,1.-c,invert);
 float y=lum(c);
 c=clamp(mix(vec3(y),c,saturation),0.,1.);
 if(night>0.){
   // A global split tone. Chromatic highlights keep warm and cool sources distinct.
   float ember=smoothstep(.04,.44,c.r-c.b)*smoothstep(.15,.77,c.r);
   vec3 tint=mix(vec3(.29,.53,.88),vec3(.44,.89,.90),smoothstep(.025,.53,y));
   tint=mix(tint,vec3(1.,.92,.76),smoothstep(.68,1.,y));
   vec3 moonlight=mix(tint*y,c,.35+.65*ember);
   c=mix(c,moonlight,night);
 }
 if(palette<.5)return c;
 if(palette<1.5)return vec3(y);
 vec3 tint=palette<2.5?vec3(.13,1.,.72):palette<3.5?vec3(.32,.68,1.):vec3(1.,.48,.105);
 return clamp(mix(tint,vec3(1.),smoothstep(.45,1.,y))*y*1.35,0.,1.);
}
void main(){
 vec4 desc=texture(layoutMap,uv);
 float factor=1.+desc.r;
 vec2 dims=grid*factor;
 vec2 key=floor(uv*dims);
 vec2 p=(key+.5)/dims;
 float random=hash(key+factor*17.);
 float jitter=hash(key.yx-vec2(31.,14.));
 float amount=0.,face=0.,subject=1.;
 if(isStill>.5&&focus>.0){
   float m=textureLod(focusTexture,vec2(p.x,1.-p.y),feather).r;
   subject=smoothstep(threshold-.21,threshold+.21,m);
   face=portrait*texture(faceTexture,vec2(p.x,1.-p.y)).a*mix(1.,subject,focus);
   amount=focus*(1.-subject);
 }
 float mip=log2(float(textureSize(frame,0).x)/dims.x);
 float lod=max(0.,mip-1.6)+amount*softness;
 vec3 mean=vec3(0.),peak=vec3(0.);
 float hi=0.,lo=1.;
 for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
   vec3 c=textureLod(frame,p+vec2(x,y)*.334/dims,lod).rgb;
   float l=lum(c);
   if(l>hi){peak=c;hi=l;}
   lo=min(lo,l);
   mean+=c/9.;
 }
 float local=lum(mean);
 float detail=local-lum(textureLod(frame,p,max(0.,mip+1.6)).rgb);
 float acutance=isStill>.5?localContrast:.20;
 mean+=clamp(detail,-.15,.15)*(acutance*.65+face*features)*(1.-amount)*smoothstep(.01,.21,local);
 mean=mix(vec3(lum(mean)),mean,max(.0,1.+boost*subject*step(.0001,focus)-.50*amount-.22*face));
 int material=int(round(desc.g*255.));
 vec3 rgb=mix(mean,peak,(1.-face)*edges*(.18+.26*step(.5,tagged))*smoothstep(.06,.68,hi-lo));
 if(isStill>.5)rgb*=1.-highlights*smoothstep(.55,1.,local);
 rgb=tone(rgb)*mix(1.,bgLevel,amount);
 float y=lum(rgb);
 if(y<noiseCut){frag=vec4(0.);return;}
 float strength=structure*(1.-.63*face);
 int family=jitter<strength?material:0;
 float angle=(desc.b-.5)*3.14159265;
 if((material==0||material==1||material==6)&&jitter<strength*desc.a*edges*.92){
   family=abs(angle)<.42?9:abs(angle)>1.16?10:angle>0.?11:12;
 }
 // Ordered density with a stable spatial seed. Brightness changes do not reseed the field.
 float intensity=mix(y,max(max(rgb.r,rgb.g),rgb.b),.19);
 float density=.09+.86*(1.-exp(-2.05*pow(intensity,.83)));
 density+=clamp(detail,-.16,.16)*relief*(1.-amount);
 density+=(random-.5)*variety*(1.-.53*face)*.47;
 density+=.095*subject*focus;
 if(family==2)density=mix(density,.18+.61*random,.41);
 if(family==8)density=max(.42,density);
 int col=int(clamp(density,0.,1.)*255.);
 vec3 entry=texelFetch(lookup,ivec2(col,family),0).rgb;
 if(tagged<.5){
   // Energy the paint pass will have to print. A sign whose heaviest stroke
   // cannot hold it would leave a dark hole, so step up the optical ramp.
   float goal=pow(max(rgb.r,max(rgb.g,rgb.b)),.91)*level*1.07;
   for(int k=1;k<=4;k++){
     if(texelFetch(lookup,ivec2(int(round(entry.r*255.)),14),0).b>=goal)break;
     int next=min(255,col+k*42);
     entry=texelFetch(lookup,ivec2(next,k<3?family:0),0).rgb;
   }
   float range=hi-lo;
   if(range>.055&&edges>0.){
     // Compare a 4x4 picture of the cell with the measured ink of every sign.
     vec4 rows[4];float total=0.;
     for(int y=0;y<4;y++)for(int x=0;x<4;x++){
       float l=lum(textureLod(frame,p+(vec2(x,y)-1.5)*.25/dims,max(0.,mip-2.)+amount*softness).rgb);
       rows[y][x]=l;total+=l/16.;
     }
     float power=1e-6;
     for(int y=0;y<4;y++){rows[y]-=total;power+=dot(rows[y],rows[y]);}
     float drive=edges*(1.-.75*amount)*smoothstep(.045,.24,range)*1.15,best=1e4;
     int limit=int(glyphTotal);
     for(int i=1;i<96;i++){
       if(i>=limit)break;
       float optical=texelFetch(descriptors,ivec2(4,i),0).r;
       float cost=abs(mix(optical,float(i)/max(1.,glyphTotal-1.),.6)-density)*.95;
       cost+=max(0.,goal-texelFetch(lookup,ivec2(i,14),0).b)*3.2;
       cost+=.07*variety*fract(random*31.+float(i)*.618034);
       if(cost-drive>best)continue;
       float along=0.,sum=0.,square=1e-6;
       for(int y=0;y<4;y++){
         vec4 ink=texelFetch(descriptors,ivec2(y,i),0);
         along+=dot(ink,rows[y]);sum+=dot(ink,vec4(1.));square+=dot(ink,ink);
       }
       cost-=drive*along/sqrt(power*max(1e-4,square-sum*sum/16.));
       if(cost<best){best=cost;entry.r=float(i)/255.;}
     }
   }
 }
 float id=entry.r;
 // Keep colored strokes even in low light. No sampled photograph in the output.
 float spread=pow(intensity,.81)*1.02;
 vec3 ink=rgb/max(.012,intensity)*spread;
 ink*=clamp((.059+.295*density)/max(.06,entry.b),.82,1.27);
 if(tagged>.5){
   ink*=mix(.84,1.03,smoothstep(.04,.66,intensity));
   if(material==2)ink*=.68+.54*random;
   if(material==3)ink*=.91+.25*random;
   if(material==8||material==4)ink*=1.16;
   // Compress RGB jointly. Individual channel clipping would turn every lamp white.
   ink/=max(1.,.98*max(max(ink.r,ink.g),ink.b));
 }
 // Untagged video and stills carry a desired energy per cell. Paint
 // solves for the actual intensity from measured coverage of its final glyph.
 if(tagged<.5)ink=rgb;
 ink*=1.+(tagged>.5?.13:.075)*(random-.5)*variety;
 ink=clamp(ink,0.,1.);
 if(stability>0.){
   vec4 old=texture(history,p);
   float delta=max(abs(lum(old.rgb)-lum(ink)),.45*length(old.rgb-ink));
   if(old.a>.0&&delta<.086*stability)id=old.a;
 }
 frag=vec4(ink,id);
}`);
  const paint=program(header+`
uniform sampler2D letters,cells,layoutMap,lookup;
uniform float glow,gain,level,strokeId,rain,snow; uniform vec3 flakes; uniform vec2 outputSize;
float sign1(vec2 q,float id){
 if(any(lessThan(q,vec2(.02)))||any(greaterThan(q,vec2(.98))))return 0.;
 return textureLod(letters,(vec2(mod(id,12.),floor(id/12.))+q)/vec2(12.,8.),0.).r;
}
// Rain and snow are signs too, in three layers of depth. All of them return to their places in one loop.
vec3 falling(bool model){
 vec3 sum=vec3(0.);
 vec2 at=uv*outputSize;
 float em=outputSize.y/110.,turn=time/6.28318530718;
 for(int i=0;i<3;i++){
  if(model&&i>0)break;
  float s=float(i),z=1.-.27*s,far=1.-.25*s;
  if(rain>0.){
   float W=em*3.2*z,H=outputSize.y*.55,x=(at.x-at.y*(.07+.16*wind)+s*71.)/W,id=floor(x);
   float a=hash(vec2(id,s+3.)),b=hash(vec2(id,s+40.));
   if(b<rain){
    float y=(fract(at.y/H+turn*(54.+floor(a*20.))+b*7.)-.5)*H;
    vec2 q=vec2((fract(x)-.5-(a-.5)*.55)*W/(em*1.15*z),-y/(em*(5.+5.*a)*z))+.5;
    sum=max(sum,vec3(.50,.66,.80)*sign1(q,strokeId)*far*(.55+.45*a));
   }
  }
  if(snow>0.){
   float W=em*5.6*z;
   vec2 p=vec2(at.x+s*37.,at.y+turn*34.*W)/W,id=vec2(floor(p.x),mod(floor(p.y),34.));
   float a=hash(id+s*9.),b=hash(id.yx+s*5.+60.);
   if(b<snow*.55){
    vec2 d=fract(p)-.5-vec2((a-.5)*.4+.16*sin(time*(2.+floor(a*3.))+b*40.),(b-.5)*.5);
    vec2 q=vec2(d.x,-d.y)*W/(em*(1.+1.1*a)*z)+.5;
    sum=max(sum,vec3(.80,.90,1.)*sign1(q,a<.33?flakes.x:a<.66?flakes.y:flakes.z)*far*(.6+.4*b));
   }
  }
 }
 return sum;
}
void main(){
 vec4 f=texture(layoutMap,uv);
 vec2 dims=grid*(1.+f.r);
 vec2 pos=uv*dims,key=floor(pos);
 vec4 cell=texture(cells,uv);
 float id=round(cell.a*255.);
 vec3 leaf=vec3(0.);
 if(rain+snow>0.)leaf=max(leaf,falling(int(round(f.g*255.))==7)*gain);
 if(id<.5){frag=vec4(min(leaf,1.),1.);return;}
 vec2 q=vec2(fract(pos.x)-.5,.5-fract(pos.y));
 float seed=hash(key+11.);
 int mat=int(round(f.g*255.));
 float fl=structure;
 float slope=0.;
 if(mat==2){
   float flow=sin(uv.x*13.+uv.y*8.-time*2.)+.5*sin(uv.x*41.-time*3.);
   slope=(.31*(seed-.5)+.19*flow*wind)*fl;
 }else if(mat==4)slope=fl*(seed-.5)*.24;
 else if(mat==3)q.y+=.075*fl*sin(uv.x*55.+uv.y*42.+time*3.)*water;
 else if(mat==5)slope=.13*fl*sin(uv.x*48.+time*2.)*wind;
 else slope=.11*fl*sin((f.b-.5)*6.28318)*f.a;
 q.x+=q.y*slope;
 vec2 origin=vec2(mod(id,12.),floor(id/12.));
 vec2 stepSize=dims/outputSize/3.;
 vec3 masks=vec3(0.);
 for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
    vec2 s=q+.5+vec2(x,y)*stepSize;
    masks+=textureLod(letters,(origin+clamp(s,vec2(.018),vec2(.982)))/vec2(12.,8.),0.).rgb;
 }
 masks/=9.;
 float mask=masks.r;
 if(tagged<.5){
   vec3 area=texelFetch(lookup,ivec2(int(id),14),0).rgb;
   float peak=max(.001,max(cell.r,max(cell.g,cell.b)));
   float energy=pow(peak,.91)*level;
   float goal=energy*1.07;
   float k1=clamp((goal-area.r)/max(.001,area.g-area.r),0.,1.);
   float k2=clamp((goal-area.g)/max(.001,area.b-area.g),0.,1.);
   float avg=mix(mix(area.r,area.g,k1),area.b,k2);
   mask=mix(mix(masks.r,masks.g,k1),masks.b,k2);
   float strength=min(1.,energy/max(.008,avg));
   frag=vec4(cell.rgb/peak*(mask*strength*gain),1.);
   return;
 }
 vec3 lit=cell.rgb*(1.+glow*mix(.26,.12,tagged));
 vec3 ink=gain*min(vec3(1.),lit)*pow(mask,1.04-.62*glow);
 frag=vec4(min(max(ink,leaf),1.),1.);
}`);
  const mixLight=program(header+`
uniform sampler2D inkLayer;
uniform float bloom,radius;
void main(){
 vec3 c=textureLod(inkLayer,uv,0.).rgb;
 vec3 near=textureLod(inkLayer,uv,radius).rgb;
 vec3 wide=textureLod(inkLayer,uv,radius+2.35).rgb;
 if(tagged<.5){
   // Diffusion moves energy out of the strokes instead of adding a duplicate exposure.
   frag=vec4(mix(c,.72*near+.28*wide,bloom*.46),1.);
   return;
 }
 vec3 aura=near*(.12+1.14*smoothstep(.10,.49,lum(near)))+wide*(.21+1.15*smoothstep(.14,.37,lum(wide)));
 if(tagged>.5)aura+=textureLod(inkLayer,uv,radius+4.4).rgb*.26+wide*.28;
 frag=vec4(c+(1.-c)*(1.-exp(-aura*bloom*1.6)),1.);
}`);
  function draw(opts){
    const {w,h,cells,inkLayer,grid,scale,glyphs,historyId,stamp}=opts;
    const [x,y]=grid,cw=x*scale,ch=y*scale;
    updateTable(glyphs);
    layout.resize(x,y);cells.resize(cw,ch);
    const signId=c=>Math.max(0,glyphs.findIndex(x=>x.ch===c));
    const params={...opts,layoutMap:layout,lookup,history,layoutHistory,outputSize:[w,h],glyphTotal:glyphs.length,
      strokeId:signId('|'),rain:opts.rain||0,snow:opts.snow||0,flakes:['*','.','+'].map(signId),
      level:Math.min(.51+.17*opts.glow,ceiling/1.07)};
    const reuse=historyId&&historyKey===historyId&&stamp>=previousTime&&stamp-previousTime<.125;
    if(!reuse)params.stability=0;
    params.hold=params.stability;
    analyze(params,x,y,layout.fbo);
    select(params,cw,ch,cells.fbo);
    if(historyId&&opts.stability>0){
      history.resize(cw,ch);history.bind();
      g.copyTexSubImage2D(g.TEXTURE_2D,0,0,0,0,0,cw,ch);
      layoutHistory.resize(x,y);
      g.bindFramebuffer(g.FRAMEBUFFER,layout.fbo);layoutHistory.bind();
      g.copyTexSubImage2D(g.TEXTURE_2D,0,0,0,0,0,x,y);
      historyKey=historyId;previousTime=stamp;
    }
    if(opts.bloom>0){
      inkLayer.resize(w,h);
      paint(params,w,h,inkLayer.fbo);
      g.bindFramebuffer(g.FRAMEBUFFER,null);
      inkLayer.bind();
      g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.LINEAR_MIPMAP_LINEAR);
      g.generateMipmap(g.TEXTURE_2D);
      mixLight({inkLayer,tagged:opts.tagged,bloom:opts.bloom,radius:Math.max(1,Math.log2(w/x)-1)},w,h);
    }else paint(params,w,h);
    return [cw,ch];
  }
  return {draw,reset(){historyKey=''},layout};
}

export {makeSurface};
