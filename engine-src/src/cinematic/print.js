/* Type on black. Unlike field.js, which fits the ink so that every cell repeats
   the energy of the picture, here the sign itself is the tone: dark areas stay
   empty, mid tones are thin signs, light is dense signs. One regular grid. */
function makePrint(device){
  const {g,program,texture}=device;
  const history=texture(12,g.NEAREST);
  // Smaller signs for a chosen region, and the cells of an animated picture. Bound right before use.
  let small,moved,movedSmall;
  let historyKey='',previousTime=-10,last=null;
  const select=program(`#version 300 es
precision highp float;
precision highp int;
in vec2 uv;
out vec4 frag;
uniform sampler2D frame,descriptors,focusTexture,faceTexture,history,phrase;
uniform vec2 phraseSize;
uniform float fine;
uniform vec2 grid;
uniform float contrast,exposure,shadows,saturation,palette,invert,noiseCut,edges,variety,glyphCount;
uniform float localContrast,highlights,isStill,focus,bgLevel,feather,threshold,stability,split,night;
float lum(vec3 c){return dot(c,vec3(.25,.65,.10));}
// Exposure with a shoulder: a lifted night photo keeps its skin and lamps.
vec3 expose(vec3 v){return exposure>1.?v*exposure/(1.+(exposure-1.)*v):v*exposure;}
float adjust(float y){
 y=clamp(expose(vec3(y)).x+shadows*sqrt(y)*(1.-y)*.6,0.,1.);
 y-=max(0.,highlights)*smoothstep(.6,1.,y)*.35;
 y=clamp((pow(y,.80)-.46)*contrast*1.02+.50,0.,1.);
 return mix(y,1.-y,invert);
}
void main(){
 vec2 cell=floor(uv*grid),p=(cell+.5)/grid;
 float mip=max(0.,log2(float(textureSize(frame,0).x)/grid.x)-2.);
 vec3 mean=vec3(0.);vec4 rows[4];float hi=0.,lo=1.,raw=0.;
 for(int y=0;y<4;y++)for(int x=0;x<4;x++){
   vec3 c=textureLod(frame,p+(vec2(x,y)-1.5)*.25/grid,mip).rgb;
   float l=lum(c);rows[y][x]=l;mean+=c/16.;raw+=l/16.;hi=max(hi,l);lo=min(lo,l);
 }
 // Push the cell away from its neighbours, so that shapes separate.
 float around=0.;
 for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++)if(x!=0||y!=0)around+=lum(textureLod(frame,p+vec2(x,y)/grid,mip+2.).rgb)/8.;
 float y=adjust(clamp(raw+(raw-around)*(.18+localContrast*1.5),0.,1.));
 if(isStill>.5&&focus>0.){
   float m=textureLod(focusTexture,vec2(p.x,1.-p.y),feather).r;
   y*=mix(1.,bgLevel,focus*(1.-smoothstep(threshold-.21,threshold+.21,m)));
 }
 // This cell belongs to the region of smaller signs: leave a mark instead of a sign.
 if(fine>.5){
   vec2 q=vec2(p.x,1.-p.y);
   if(max(smoothstep(threshold-.08,threshold+.08,textureLod(focusTexture,q,1.).r),textureLod(faceTexture,q,0.).r)>.5){frag=vec4(1.,0.,0.,0.);return;}
 }
 float seed=fract(52.9829189*fract(dot(cell,vec2(.06711056,.00583715))));
 // A saturated color looks as bright as a denser grey, so it earns a slightly heavier sign.
 float chroma=max(mean.r,max(mean.g,mean.b))-min(mean.r,min(mean.g,mean.b));
 y=min(1.,y+chroma*.34*smoothstep(.12,.45,chroma));
 float want=y+(seed-.5)*(.04+.11*variety)*smoothstep(.03,.2,y);
 if(want<.05+noiseCut*2.){frag=vec4(0.);return;}
 // Strokes follow a contour only where the cell really holds one.
 float power=1e-6;for(int k=0;k<4;k++){rows[k]-=raw;power+=dot(rows[k],rows[k]);}
 float drive=edges*.16*smoothstep(.07,.30,hi-lo);
 float best=1e4,dim=1.;int id=0;
 int limit=int(glyphCount);
 if(phraseSize.x>.5){
   // The place decides the letter, so that words stay whole. Tone goes to its weight and to the light of its ink.
   float len=phraseSize.x,row=grid.y-1.-cell.y;
   int at=int(row*(grid.x-mod(grid.x,len)+floor(len*.38))+cell.x)%int(len);
   for(int k=0;k<int(phraseSize.y);k++){
     int i=int(texelFetch(phrase,ivec2(at,k),0).r*255.+.5);
     if(i==0){frag=vec4(0.);return;}
     float t=pow(texelFetch(descriptors,ivec2(4,i),0).r,.4545);
     if(abs(t-want)<best){best=abs(t-want);id=i;dim=clamp(want/t,.2,1.);}
   }
   limit=0;
 }
 for(int i=0;i<96;i++){
   if(i>=limit)break;
   // Ink adds up as light, the eye reads its root.
   float t=pow(texelFetch(descriptors,ivec2(4,i),0).r,.4545);
   float cost=abs(t-want);
   if(cost-drive>best)continue;
   if(drive>0.&&i>0){
     float along=0.,sum=0.,square=1e-6;
     for(int k=0;k<4;k++){vec4 ink=texelFetch(descriptors,ivec2(k,i),0);along+=dot(ink,rows[k]);sum+=dot(ink,vec4(1.));square+=dot(ink,ink);}
     cost-=drive*along/sqrt(power*max(1e-4,square-sum*sum/16.));
   }
   if(cost<best){best=cost;id=i;}
 }
 // Color of the ink. Chroma opens up, warm and neutral tones part from each other.
 vec3 c=clamp(expose(mean)+shadows*sqrt(mean)*(1.-mean)*.6,0.,1.);
 c=mix(c,1.-c,invert);
 float l=lum(c);
 float warm=clamp((c.r-c.b-.15)/.24,0.,1.);
 c=1.05*(l+1.32*saturation*(c-l))+split*mix(vec3(-.149,-.059,.031),vec3(.34,.075,.02),warm)*smoothstep(.0,.12,l);
 c=max(c,vec3(.0));
 // Thin signs must stay legible, so their ink is never as dark as the photo was.
 float top=max(c.r,max(c.g,c.b));
 c*=max(1.,(.34+.62*want)/max(.02,top))*dim;
 c=mix(clamp(c,0.,1.),c/max(1.,max(c.r,max(c.g,c.b))),.25);
 if(night>0.){float n=lum(c);c=mix(c,mix(vec3(.30,.55,.95),vec3(.85,.96,1.),n)*n*1.15,night*(1.-.7*warm));}
 if(palette>.5){
   float n=clamp(lum(c)*1.15,0.,1.);
   vec3 tint=palette<1.5?vec3(1.):palette<2.5?vec3(.13,1.,.72):palette<3.5?vec3(.32,.68,1.):vec3(1.,.48,.105);
   c=mix(tint,vec3(1.),smoothstep(.6,1.,n))*n;
 }
 float mark=float(id)/255.;
 if(stability>0.){
   vec4 old=texture(history,p);
   if(old.a>0.&&id>0&&max(abs(lum(old.rgb)-lum(c)),.45*length(old.rgb-c))<.086*stability)mark=old.a;
 }
 frag=vec4(clamp(c,0.,1.),mark);
}`);
  const paint=program(`#version 300 es
precision highp float;
in vec2 uv;
out vec4 frag;
uniform sampler2D letters,cells,small;
uniform vec2 grid,outputSize;
uniform float glow,fine;
void main(){
 vec2 pos=uv*grid,size=grid;vec4 cell=texture(cells,uv);float id=round(cell.a*255.);
 if(fine>.5&&id<.5&&cell.r>.5){size*=2.;pos*=2.;cell=texture(small,uv);id=round(cell.a*255.);}
 if(id<.5){frag=vec4(0.,0.,0.,1.);return;}
 vec2 q=vec2(fract(pos.x),1.-fract(pos.y)),origin=vec2(mod(id,12.),floor(id/12.)),s=size/outputSize/4.;
 float mask=0.;
 for(int y=0;y<4;y++)for(int x=0;x<4;x++)
   mask+=textureLod(letters,(origin+clamp(q+(vec2(x,y)-1.5)*s,vec2(.018),vec2(.982)))/vec2(12.,8.),0.).r;
 frag=vec4(min(vec3(1.),cell.rgb*(1.+.35*glow))*mask/16.,1.);
}`);
  const light=program(`#version 300 es
precision highp float;
in vec2 uv;
out vec4 frag;
uniform sampler2D inkLayer;
uniform float bloom,radius;
void main(){
 vec3 c=textureLod(inkLayer,uv,0.).rgb;
 vec3 halo=.65*textureLod(inkLayer,uv,radius).rgb+.35*textureLod(inkLayer,uv,radius+2.).rgb;
 // Only bright groups of signs give off light, the gaps in shadow stay black.
 halo*=smoothstep(.10,.42,max(halo.r,max(halo.g,halo.b)));
 frag=vec4(c+(1.-c)*halo*bloom*.55,1.);
}`);
  // A still picture in motion. Works on whole cells: signs change, light up or fall, nothing else is drawn.
  let animate;
  const motionSource=`#version 300 es
precision highp float;
precision highp int;
in vec2 uv;
out vec4 frag;
uniform sampler2D cells;
uniform vec2 grid;
uniform float unit,effect,phase,ticks,turns,power,enter,leave,glyphCount,phrased;
float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float scramble(vec2 c,float tick){return 1.+floor(hash(c+tick*7.31)*(glyphCount-1.));}
void main(){
 vec2 cell=floor(uv*grid);float tick=floor(phase*ticks);
 if(effect>2.5){
   // Columns fall into place one after another and leave the same way.
   float d=hash(vec2(floor(cell.x/unit),3.))*.55,rows=grid.y/unit;
   float a=clamp((enter-d)/.45,0.,1.),b=clamp((leave-d)/.45,0.,1.);
   float shift=floor(rows*(pow(1.-a,2.2)-b*b))*unit;
   vec2 from=vec2(cell.x,cell.y-shift);
   if(from.y<0.||from.y>=grid.y){frag=vec4(0.);return;}
   vec4 v=texelFetch(cells,ivec2(from),0);
   if(shift!=0.&&v.a>0.&&hash(from+tick)<.35)v=vec4(min(vec3(1.),v.rgb*1.25+.04),scramble(from,tick)/255.);
   frag=v;return;
 }
 vec4 v=texelFetch(cells,ivec2(cell),0);
 float id=round(v.a*255.),h=hash(cell);
 if(id<.5){frag=v;return;}
 if(effect>1.5){
   // Light signs come first, the dark ones fill in. A sign settles after a few random ones.
   float light=max(v.r,max(v.g,v.b)),order=.55*(1.-light)+.45*h;
   float s=(min(enter,1.-leave)*1.25-order)/.25;
   if(s<=0.){frag=vec4(0.);return;}
   if(s<1.)v=vec4(min(vec3(1.),v.rgb*(.55+.75*s)),scramble(cell,tick)/255.);
   frag=v;return;
 }
 // Every sign lives at its own pace, and the whole cycle closes without a seam.
 float step=mod(floor(phase*ticks+h*ticks),ticks),r=hash(cell+step*vec2(5.17,2.39));
 if(phrased<.5&&r<.06+.26*power)id=clamp(id+floor(hash(cell.yx+step*3.7)*7.)-3.,1.,glyphCount-1.);
 vec2 p=cell/grid;
 float wave=sin(6.2831853*(phase*turns-p.x*1.1-p.y*.7)),spark=smoothstep(1.-.05*power,1.,hash(cell*1.7+step));
 v.rgb=min(vec3(1.),v.rgb*(1.+power*(.42*wave+1.1*spark)));
 frag=vec4(v.rgb,id/255.);
}`;
  return {
    reset(){historyKey=''},
    /** What the last draw put on the canvas: textures with cells and their grids, for vector export. */
    get last(){return last},
    draw(o){
      const {w,h,grid,cells,inkLayer,historyId,stamp}=o,[x,y]=grid;
      cells.resize(x,y);
      const hold=historyId&&historyKey===historyId&&stamp>=previousTime&&stamp-previousTime<.125;
      const params={...o,history,outputSize:[w,h],stability:hold?o.stability:0};
      params.fine=+!!o.fine;params.phraseSize=o.phraseSize||[0,0];
      if(o.fine){
        small||=texture(13,g.NEAREST);small.resize(x*2,y*2);
        select({...params,grid:[x*2,y*2],fine:0,stability:0},x*2,y*2,small.fbo);
        params.small=small;
      }
      select(params,x,y,cells.fbo);
      if(historyId&&o.stability>0){
        history.resize(x,y);g.bindFramebuffer(g.FRAMEBUFFER,cells.fbo);history.bind();
        g.copyTexSubImage2D(g.TEXTURE_2D,0,0,0,0,0,x,y);historyKey=historyId;previousTime=stamp;
      }
      if(o.motion){
        animate||=program(motionSource);moved||=texture(15,g.NEAREST);
        const m={...o.motion,glyphCount:o.glyphCount,phrased:+(params.phraseSize[0]>0)};
        moved.resize(x,y);animate({...m,cells,grid:[x,y],unit:1},x,y,moved.fbo);
        if(o.fine){movedSmall||=texture(12,g.NEAREST);movedSmall.resize(x*2,y*2);animate({...m,cells:small,grid:[x*2,y*2],unit:2},x*2,y*2,movedSmall.fbo);movedSmall.bind();params.small=movedSmall}
        moved.bind();params.cells=moved;
      }
      last={cells:params.cells,small:o.fine?params.small:null,grid:[x,y],glow:o.glow};
      if(!(o.bloom>0)){paint(params,w,h);return [x,y]}
      inkLayer.resize(w,h);paint(params,w,h,inkLayer.fbo);
      g.bindFramebuffer(g.FRAMEBUFFER,null);inkLayer.bind();
      g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.LINEAR_MIPMAP_LINEAR);g.generateMipmap(g.TEXTURE_2D);
      light({inkLayer,bloom:o.bloom,radius:Math.max(1,Math.log2(w/x)-1)},w,h);
      return [x,y];
    },
  };
}
export {makePrint};
