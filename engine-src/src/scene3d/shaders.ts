/** Both depth and colour passes run the exact same deformation. The character grid
 * uses undeformed local coordinates so it stays attached to articulated objects. */
export const vertex = `#version 300 es
precision highp float;
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec3 color;
layout(location=3) in vec2 uv;
layout(location=4) in mat4 instance;
layout(location=8) in vec4 joints;
layout(location=9) in vec4 weights;
layout(location=10) in vec3 shift;
layout(location=11) in vec3 turn;
uniform mat4 vp;
uniform bool skinned;
uniform highp sampler2D bones;
mat4 bone(float i){
 int y=int(i);
 return mat4(texelFetch(bones,ivec2(0,y),0),texelFetch(bones,ivec2(1,y),0),texelFetch(bones,ivec2(2,y),0),texelFetch(bones,ivec2(3,y),0));
}
uniform vec4 wind;
uniform float time;
out vec3 localPos,worldPos,worldN,vColor;
flat out float instanceKey;
out vec2 tex;
void main(){
 mat4 model=instance;
 instanceKey=instance[0].w;model[0].w=0.;
 if(skinned){
   mat4 skin=weights.x*bone(joints.x)+weights.y*bone(joints.y)
             +weights.z*bone(joints.z)+weights.w*bone(joints.w);
   model=instance*skin;
 }
 vec3 p=position+shift;
 vec3 n=normal+turn;
 if(wind.x!=0.0){
    float h=max(0.,p.y-wind.w);
    float phase=dot(instance[3].xz,vec2(.55,.28))+time*wind.y+wind.z*p.y;
    p.x+=wind.x*h*sin(phase);
    if(h>0.)n.y-=n.x*wind.x*(sin(phase)+h*wind.z*cos(phase));
 }
 localPos=position;tex=uv;vColor=color;
 worldPos=(model*vec4(p,1.)).xyz;
 worldN=transpose(inverse(mat3(model)))*n;
 gl_Position=vp*vec4(worldPos,1.);
}`;
export const depth = `#version 300 es
precision highp float;
in vec2 tex;
uniform sampler2D albedo;
uniform vec4 baseColor;
uniform float cutoff;
void main(){if(texture(albedo,tex).a*baseColor.a<cutoff)discard;}
`;
export const fragment = `#version 300 es
precision highp float;
precision highp sampler2DShadow;
precision highp samplerCubeShadow;
in vec3 localPos,worldPos,worldN,vColor;
flat in float instanceKey;
in vec2 tex;
uniform sampler2D albedo,atlas,reliefMap,glossMap,glowMap;
uniform ivec3 maps;
uniform vec2 glossScale,weather,clearing;
uniform vec3 glowScale,clearEye,clearTarget;
uniform float reliefScale,exposed;
float metalness,rough;
uniform sampler2DShadow sunMap;
uniform samplerCubeShadow lampMap;
uniform vec4 baseColor;
uniform vec3 emission,eye,ambient,sunDir,sunColor,fogColor;
uniform vec4 lamps[8];
uniform vec3 energy[8];
uniform int lampCount;
uniform mat4 sunVP;
uniform bool shadeSun,shadePoint,uvGrid,strictGlyphs;
uniform float glyphLock,inkGain,inkCutoff,instanceVariation;
uniform vec2 cells;
uniform float ramp[32];
uniform int count;
uniform float surface,cutoff,bias,pointNear,pointBias,fog,metal,roughness,underpaint,variation,exposure;
out vec4 outColor;
float sunVisibility(vec3 n){
 if(!shadeSun)return 1.;
 vec3 p=(sunVP*vec4(worldPos,1.)).xyz*.5+.5;
 if(any(lessThanEqual(p,vec3(0.)))||any(greaterThanEqual(p,vec3(1.))))return 1.;
 float ref=p.z-bias*(1.+2.*(1.-abs(dot(n,sunDir))));
 vec2 stepSize=1./vec2(textureSize(sunMap,0));
 float sum=0.;
 for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
  sum+=texture(sunMap,vec3(p.xy+vec2(float(i),float(j))*stepSize,ref));
 }
 return sum/9.;
}
float pointVisibility(vec3 ray,float farPlane,vec3 n){
 float d=max(abs(ray.x),max(abs(ray.y),abs(ray.z)));
 float z=d-pointBias*(1.+2.*(1.-abs(dot(n,normalize(ray)))));
 if(z<=pointNear)return 1.;
 float ref=farPlane*(1.-pointNear/z)/(farPlane-pointNear);
 return texture(lampMap,vec4(ray,ref));
}
vec3 illuminate(vec3 l,vec3 n,vec3 v,vec3 pigment){
 float diffuse=max(0.,dot(n,l));
 vec3 halfVector=(v+l)/max(.0001,length(v+l));
 float shine=pow(max(0.,dot(n,halfVector)),mix(100.,5.,rough));
 return diffuse*(pigment*(1.-metalness*.65)+mix(vec3(.045+.25*weather.y*exposed),pigment,metalness)*shine*(2.-rough));
}
float hash(vec2 p){
 vec3 v=fract(p.xyx*vec3(.1031,.103,.0973));
 v+=dot(v,v.yzx+33.33);
 return fract((v.x+v.y)*v.z);
}
// What hides the target dissolves in an even pattern, so that it fades instead of being cut.
void clear(){
 if(clearing.x<=0.)return;
 // Measured on the plan of the place, so that a column goes as a whole.
 vec2 axis=clearTarget.xz-clearEye.xz,v=worldPos.xz-clearEye.xz;
 float len=max(.01,length(axis)),along=dot(v,axis)/len,aside=length(v-axis/len*along)*len/max(.1,along);
 float hidden=(1.-smoothstep(clearing.x,clearing.x*1.5,aside))*(1.-smoothstep(len-clearing.x*1.7,len-clearing.x*1.35,along))*smoothstep(clearing.y,clearing.y+.35,worldPos.y);
 ivec2 p=ivec2(gl_FragCoord.xy)&3;
 int q=p.x^p.y;
 float order=float(((q&1)<<3)|((p.y&1)<<2)|(q&2)|(p.y>>1))/16.;
 if(hidden>order+.03)discard;
}
void main(){
 clear();
 vec3 plane=abs(cross(dFdx(localPos),dFdy(localPos)));
 vec2 coord=uvGrid?tex:(plane.y>=plane.x&&plane.y>=plane.z?localPos.xz:(plane.x>plane.z?vec2(-localPos.z,-localPos.y):vec2(localPos.x,-localPos.y)));
 vec2 grid=coord*cells;
 vec2 footprint=fwidth(grid);
 vec4 map=texture(albedo,tex);
 if(map.a*baseColor.a<cutoff)discard;
 float tint=hash(vec2(instanceKey,37.));
 vec2 glyphSeed=floor(grid)+vec2(tint,fract(instanceKey*.618034))*instanceVariation*127.;
 vec3 pigment=max(vec3(0.),map.rgb*baseColor.rgb*vColor);
 pigment*=mix(vec3(1.),mix(vec3(.26,.39,.45),vec3(1.34,1.15,.84),tint),instanceVariation);
 vec3 N=worldN/max(1e-6,length(worldN));
 vec3 V=eye-worldPos;V/=max(.0001,length(V));
 if(dot(N,V)<0.)N=-N;
 metalness=metal;rough=roughness;
 vec3 own=emission;
 if(maps.x+maps.y+maps.z>0){
  vec3 px=dFdx(worldPos),py=dFdy(worldPos);
  vec2 tx=dFdx(tex),ty=dFdy(tex);
  if(maps.x>0){
   // The frame of the picture comes from derivatives. Green points against v.
   vec3 a=cross(py,N),b=cross(N,px),T=a*tx.x+b*ty.x,B=a*tx.y+b*ty.y;
   float size=max(dot(T,T),dot(B,B));
   if(size>0.){
    float side=sign(dot(cross(px,py),N));
    vec3 r=texture(reliefMap,tex).xyz*2.-1.;
    N=normalize((T*r.x-B*r.y)*side*reliefScale/sqrt(size)+N*max(.05,r.z));
   }
  }
  if(maps.y>0){vec2 q=texture(glossMap,tex).gb*glossScale;rough=clamp(q.x,.05,1.);metalness=clamp(q.y,0.,1.);}
  if(maps.z>0)own+=texture(glowMap,tex).rgb*glowScale;
 }
 if(weather.x+weather.y>0.){
  float up=smoothstep(.25,.75,N.y)*exposed;
  pigment=mix(pigment*(1.-.35*weather.y*exposed),vec3(.50,.58,.68),weather.x*up*(.72+.28*hash(floor(worldPos.xz*9.))));
  rough=mix(rough,.22,weather.y*exposed*.8);
 }
 vec3 light=ambient*pigment+own;
 light+=sunColor*sunVisibility(N)*illuminate(sunDir,N,V,pigment);
 for(int i=0;i<8;i++){
   if(i>=lampCount)break;
   vec3 delta=lamps[i].xyz-worldPos;
   float d=max(.0001,length(delta)),range=lamps[i].w;
   float attenuation=max(0.,1.-d*d/(range*range));
   float visibility=1.;
   if(i==0 && shadePoint && d<range && d>.0001)visibility=pointVisibility(-delta,range,N);
   light+=energy[i]*(attenuation*attenuation*visibility/(1.+d*d*.28))*illuminate(delta/d,N,V,pigment);
 }
 float edge=pow(1.-max(0.,dot(V,N)),3.);
 light+=edge*pigment*.18;
 float luma=dot(pigment,vec3(.2126,.7152,.0722));
 float litTone=1.-exp(-dot(light,vec3(.2126,.7152,.0722))*exposure);
 float tone=clamp(sqrt(max(0.,mix(luma,litTone,.65)))*.95+(hash(glyphSeed)-.5)*variation,0.,.9999);
 // A light may travel along an inscription without changing the inscription.
 float fixedTone=clamp(.05+.60*sqrt(max(luma,0.))+(hash(glyphSeed)-.5)*variation,0.,.9999);
 tone=mix(tone,fixedTone,glyphLock);
 float code=ramp[int(tone*float(count))];
 vec2 origin=vec2(mod(code,16.),floor(code/16.));
 vec2 uv=(origin+(fract(grid)*.96+.02))/vec2(16.,6.);
 float ink;
 if(strictGlyphs){
   // Take derivatives before fract() and clamp every mip to its own tile.
   float major=max(footprint.x,footprint.y),minor=min(footprint.x,footprint.y);
   bool grazing=major>max(.095,minor*1.95)&&minor<.85;
   float size=grazing?max(major*.25,minor):major;
   float lod=clamp(log2(32.*max(.0001,size))-.35,0.,5.);
   float pad=exp2(ceil(lod)-6.);
   vec2 q=fract(grid);
   // Oblique surfaces need integration along one axis only, e.g. for
   // paving stones. Limit all samples to a single font tile.
   if(grazing){
     vec2 stride=footprint.x>footprint.y?vec2(major,0.):vec2(0.,major);
     ink=0.;
     for(int s=0;s<4;s++){
       vec2 local=clamp(q+stride*(float(s)*.25-.375),vec2(pad),vec2(1.-pad));
       ink+=textureLod(atlas,(origin+local)/vec2(16.,6.),lod).r*.25;
     }
   }else{
     vec2 local=clamp(q,vec2(pad),vec2(1.-pad));
     ink=textureLod(atlas,(origin+local)/vec2(16.,6.),lod).r;
   }
 }else{
   ink=textureLod(atlas,uv,0.).r;
   ink=mix(ink,.23,smoothstep(.15,.55,max(footprint.x,footprint.y)));
 }
 if(strictGlyphs&&ink<inkCutoff)discard;
 float coverage=strictGlyphs?ink*inkGain:mix(underpaint,1.,ink);
 vec3 rgb=pow(max(vec3(0.),1.-exp(-light*exposure)),vec3(.454545))*coverage;
 float mist=1.-exp(-fog*distance(worldPos,eye));
 outColor=vec4(mix(rgb,strictGlyphs?fogColor*coverage:fogColor,mist),1.-surface/255.);
}`;
