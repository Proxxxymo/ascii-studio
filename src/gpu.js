const $ = (id) => document.getElementById(id);
const canvas = $('view'),
  gl = canvas.getContext('webgl2', { alpha: false, preserveDrawingBuffer: true, antialias: false, powerPreference: 'high-performance' });
if (!gl) {
  $('notice').textContent = 'Нужен WebGL 2. Включите аппаратное ускорение в браузере.';
  throw Error('WebGL2');
}
const g = gl,
  tex2 = g.TEXTURE_2D;
const device = asciiDevice(g);
const {texture,program} = device;
const source = texture(0),
  frame = texture(1),
  cells = texture(2, g.NEAREST),
  letters = texture(3);
const descriptors=texture(4,g.NEAREST),inkLayer=texture(5);
const buildFont=glyphAtlas(g,letters,descriptors);
let chars='',lastFont=null,glyphList;
// Words: which sign stands at every place of the phrase, one row per weight of the letter.
const phrase=texture(14,g.NEAREST);
let phraseKey='',phraseSize=[0,0];
function font(style){
const typed=style.finish===3,words=typed&&style.set==='words';
const text=words?[...(style.phrase.trim()+' ')]:[],own=new Set(text).size-1;
const levels=own*3<96?3:own*2<96?2:1;
const next=buildFont({...style,set:words?'custom':typed&&style.set==='classic'?'ink':style.set,symbols:words?text.join(''):style.symbols,
  levels:words?levels:1,tall:!!style.finish&&!typed},!lastFont);
lastFont=true;
const fresh=glyphList!==next;
if(fresh){glyphList=next;chars=next.map(x=>x.ch).join('')}
if(!words){phraseSize=[0,0];phraseKey='';return}
if(!fresh&&phraseKey===text.join(''))return;
phraseKey=text.join('');phraseSize=[text.length,levels];
const map=new ImageData(text.length,levels),ids=new Map();
next.forEach(({ch},i)=>{if(ch!==' ')ids.set(ch,[...(ids.get(ch)||[]),i])});
text.forEach((ch,x)=>(ids.get(ch)||[]).forEach((id,y)=>{map.data[(y*text.length+x)*4]=id;map.data[(y*text.length+x)*4+3]=255}));
phrase.upload(map);
}
g.disable(g.DITHER);
source.upload(make(1, 1));
const drawSource = program(
  space +
    `
in vec2 uv;
uniform float media;
void main(){
 if(media>.5){vec4 raw=texture(rocks,vec2(uv.x,1.-uv.y));frag=vec4(raw.rgb*raw.a,1.);return;}
 vec3 c=field(uv);
 frag=vec4((1.-exp(-c*1.17)+.075*sqrt(c))*smoothstep(0.,.55,t)*(1.-smoothstep(14.25,14.98,t)),1.);
}`,
);
const classify = program(`#version 300 es
precision highp float;
in vec2 uv;
uniform sampler2D frame,descriptors,focusTexture,faceTexture;
uniform float portrait,features;
uniform float isStill,focus,bgLevel,softness,localContrast,highlights,boost,feather,threshold;
uniform vec2 grid;
uniform float contrast,palette,glyphCount,exposure,saturation,edges,variety,invert,shadows,noiseCut;
out vec4 frag;
float lum(vec3 c){return dot(c,vec3(.27,.59,.14));}
vec3 grade(vec3 c){
 c=clamp((c-.35)*contrast+.35,0.,1.);
 c=clamp(c*exposure+shadows*sqrt(c)*(1.-c),0.,1.);
 c=mix(c,1.-c,invert);
 float y=lum(c);
 if(palette<.5)return clamp(mix(vec3(y),c,saturation),0.,1.);
 if(palette<1.5)return vec3(y);
 vec3 tint=palette<2.5?vec3(.13,1.,.72):palette<3.5?vec3(.32,.68,1.):vec3(1.,.48,.105);
 return clamp(mix(tint,vec3(1.),smoothstep(.45,1.,y))*y*1.35,0.,1.);
}
void main(){
 vec3 mean=vec3(0.),peak=vec3(0.);
 vec4 patchRows[4];
 float low=1.,high=0.;
 float subject=1.,amount=0.,face=0.;
 if(isStill>.5 && focus>0.){
   float m=textureLod(focusTexture,vec2(uv.x,1.-uv.y),feather).r;
   subject=smoothstep(threshold-.21,threshold+.21,m);
   face=portrait*texture(faceTexture,vec2(uv.x,1.-uv.y)).a;
   face*=mix(1.,subject,focus);
   amount=focus*(1.-subject);
 }
 float lod=max(0.,log2(float(textureSize(frame,0).x)/grid.x/4.));
 for(int y=0;y<4;y++)for(int x=0;x<4;x++){
   vec2 offset=(vec2(x,y)-1.5)*.25;
   vec3 c=textureLod(frame,uv+offset/grid,lod+amount*softness).rgb;
   if(isStill>.5){
    vec3 neighborhood=textureLod(frame,uv+offset/grid,lod+3.8).rgb;
    float y=lum(c);
    float detail=clamp(y-lum(neighborhood),-.16,.16);
    float small=lum(textureLod(frame,uv+offset/grid,max(0.,log2(float(textureSize(frame,0).x)/grid.x)+.8)).rgb);
    c+=face*features*(clamp(y-small,-.12,.12)*1.45+detail*.32);
    c+=detail*localContrast*(1.-amount)*smoothstep(.0,.19,y);
    c=mix(vec3(lum(c)),c,max(.0,1.+boost*subject*step(.0001,focus)-.68*amount-.26*face));
    c-=highlights*smoothstep(.55,1.,y)*c;
    c=clamp(c,0.,1.);
   }
   c=grade(c)*mix(1.,bgLevel,amount);
   float v=lum(c);patchRows[y][x]=v;
   mean+=c/16.;if(v>high){high=v;peak=c;}low=min(low,v);
 }
 float rnd=fract(52.982*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))));
 float range=high-low;
 vec3 rgb=mix(mean,peak,.28*(1.-face)*edges*smoothstep(.12,.7,range));
 float l=lum(rgb);
 if(l<noiseCut){frag=vec4(0.);return;}
 if(isStill>.5){
  rgb=mix(rgb,clamp(rgb*(1.+.15*boost),0.,1.),subject*focus);
  l=lum(rgb);
 }
 float target=clamp(pow(l,.62)*.84+(rnd-.5)*variety*(1.-.55*face)*.36,.04,1.);
 if(isStill>.5){
   float emphasis=focus*subject*smoothstep(.04,.46,l);
   target=mix(target,1.,.36*emphasis);
 }
 float best=1e5;int id=1;
 float influence=(1.-amount)*edges*smoothstep(.065,.48,range);
 float avg=lum(mean);
 for(int i=1;i<96;i++){
   if(float(i)>=glyphCount)break;
   float coverage=texelFetch(descriptors,ivec2(4,i),0).r;
   // Blend optical coverage with V7-style ordered ranks to avoid repeated dense glyphs.
   if(isStill>.5&&glyphCount>8.)coverage=mix(coverage,float(i)/(glyphCount-1.),.58);
   float score=abs(coverage-target);
   if(score>best+.27)continue;
   if(influence>.005){
    float align=0.;
    for(int y=0;y<4;y++){
      vec4 mask=texelFetch(descriptors,ivec2(y,i),0);
      align+=dot(mask,patchRows[y]-avg);
    }
    score-=influence*align*.28;
   }
   score+=variety*(1.-.32*face)*.145*fract(rnd*31.+float(i)*.618034);
   if(score<best){id=i;best=score;}
 }
 vec3 ink=pow(rgb,vec3(.72));
 if(isStill>.5){
   vec3 film=pow(1.-exp(-rgb*2.15),vec3(.77));
   ink=mix(ink,film,.67);
 }
 frag=vec4(ink,float(id)/255.);
}`);
// Only the cell buffer and the glyph atlas can contribute to the ink.
const paintInk = program(`#version 300 es
precision highp float;
in vec2 uv;
uniform sampler2D letters,cells;
uniform vec2 grid;
uniform float glow,isStill,gain;
out vec4 frag;
void main(){
 vec2 pos=uv*grid;
 vec4 cell=texture(cells,uv);
 float id=round(cell.a*255.);
 vec2 xy=vec2(fract(pos.x),1.-fract(pos.y));
 vec2 origin=vec2(mod(id,12.),floor(id/12.));
 float mask=texture(letters,(origin+clamp(xy,vec2(.018),vec2(.982)))/vec2(12.,8.)).a;
 if(isStill>.5){
   vec2 stepSize=fwidth(pos)/3.;
   for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
    if(x==0&&y==0)continue;
    vec2 samplePoint=xy+vec2(x,y)*stepSize;
    mask+=textureLod(letters,(origin+clamp(samplePoint,vec2(.018),vec2(.982)))/vec2(12.,8.),0.).a;
   }
   mask/=9.;
 }
 frag=vec4(gain*clamp(cell.rgb*(1.+glow*.52),0.,1.)*pow(mask,1.12-.66*glow-.145*isStill),1.);
}`);
const composite = program(`#version 300 es
precision highp float;
in vec2 uv;
uniform sampler2D inkLayer;
uniform float bloom,radius,mediaGrade;
out vec4 frag;
void main(){
 vec3 c=textureLod(inkLayer,uv,0.).rgb;
 vec3 halo=.60*textureLod(inkLayer,uv,radius).rgb+.28*textureLod(inkLayer,uv,radius+1.4).rgb+.12*textureLod(inkLayer,uv,radius+3.).rgb;
 if(mediaGrade>.5){
   // Diffuse only light emitted by the ink. Keep average brightness comparable.
   frag=vec4(mix(c,halo,bloom*.46)+(1.-c)*halo*bloom*.24,1.);
 }else frag=vec4(c+(1.-c)*(1.-exp(-halo*bloom*2.7)),1.);
}`);
const layer = make(960, 600),
  engine = new Ascii3D.Scene3D(layer, {
    shadowSize: 1024,
    pointShadowSize: 256,
    preserveDrawingBuffer: true,
    surfaces: true,
  });
let seed = 545;
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const items = Array.from({ length: 420 }, () => ({
  x: random() * 16 - 8,
  y: (random() - 0.5) * 1.25,
  z: random() * 15,
  size: 0.01 + 0.13 * random() ** 5,
  spin: random() * 6,
}));
const rock = Ascii3D.shapeModel('icosahedron');
const rigs=new WeakMap();
let clipIndex=0;
function modelRig(object){
  if(!object.rig?.clips.length)return null;
  if(!rigs.has(object))rigs.set(object,Ascii3D.createRig(object));
  return rigs.get(object);
}
function sceneFrame(t, model, rot,style=null) {
  const w = canvas.width,
    h = canvas.height;
  if (layer.width !== w || layer.height !== h) {
    layer.width = w;
    layer.height = h;
  }
  if(model?.world){
    const settings=style??current;
    const anchored=style&&useLocal(style);
    const scale=meshGrid(settings,model).scale;
    const cfg=model.frame(t,w/h,{
      ink:!!anchored,wind:settings.wind*.01,fog:settings.fog*.001,
      drift:settings.orbit*.01,power:settings.torch/55,progress:t*settings.travel/50,
      density:scale,spacing:1.5/(1.1+settings.spacing*.008),
      lock:settings.lockInk*.01,variety:settings.variety/45,
      charset:anchored&&settings.set!=='classic'?meshCharacters(settings):null,
      bloom:anchored?settings.base*.027:0,exposure:anchored?1.84*2**((settings.exposure-50)/32):1,
      metal:settings.metal*.01,tilt:rot.y,yaw:rot.x,zoom:Math.min(2.5,Math.max(.63,rot.zoom))
    });
    model.stats=engine.render(cfg);
  } else if (model) {
    const {center,scale}=meshFit(model);
    const rig=modelRig(model);
    if(rig)rig.pose({clip:Math.min(clipIndex,rig.clips.length-1),time:t});
    // A clip is the motion. The turntable is for still models.
    const spin=rig?0:t*2*Math.PI/15;
    const anchored=style&&useLocal(style);
    const night=style?.finish===2;
    const light=anchored?style.orbit*.01:0;
    const lx=-2+light*(2+3.1*Math.sin(spin+.86)),lz=2+light*(3.25*Math.cos(spin+.86)-2);
    engine.render({
      time:t,exposure:anchored?2**((style.exposure-47)/32):1,
      bloom:anchored?style.base*.011:0,bloomThreshold:.092,
      camera: { eye: [0, 1, 4.8 / Math.min(1, w / h)], target: [0, 0, 0] },
      nodes: [
        {
          id: 'root',
          rotation: [rot.y + (kind==='knot'?.91:kind==='torus'?.62:.06), spin + rot.x, 0],
          scale: scale * rot.zoom,
        },
        {
          id: 'model',
          parent: 'root',
          model,
          skin: rig?.skin,
          position: center,
          style: anchored?linkedStyle(style,model):{ underpaint: 1 },
        },
      ],
      sun: { direction: [0.6, 1, 0.7], color: night?[.32,.52,1.22]:[1.6, 1.4, 1.2], shadow: !!anchored,span:6,bias:.001 },
      points:anchored?[
       {position:[lx,1.1,lz],color:night?[10,3.8,.78]:[2.2,6,8],range:6,shadow:true},
       {position:[2,0,-2.5],color:[.13,3.5,5.3],range:6}
      ]:[{ position: [-2, 1, -1], color: [0.2, 2, 3], range: 6 }],
      background: anchored?[0,0,0]:[0.012, 0.018, 0.02],
    });
  } else {
    const instances = items.map(({ x, y, z, size, spin }) => ({
      position: [x + t * 0.8, y - 0.34 * x - 2.7 + 0.17 * t, z + t * 1.72 - 17],
      rotation: [spin + t * 0.31, spin * 0.46, t * 0.23],
      scale: [size, size * 0.72, size * 1.23],
    }));
    engine.render({
      camera: { eye: [0, 0, 4], target: [0, 0, 0], fov: 1.04 },
      background: [0, 0, 0],
      sun: { direction: [-1, 1, -0.28], color: [1.7, 1.3, 1.1], shadow: false },
      ambient: [0.009, 0.019, 0.05],
      nodes: [{ id: 'belt', model: rock, instances, style: { underpaint: 1, color: [0.47, 0.45, 0.43] } }],
    });
  }
  source.upload(layer);
}
const field = makeSurface(device), print = makePrint(device);
const surface = {draw:(o)=>field.draw(o),reset(){field.reset();print.reset()},get layout(){return field.layout}};
const drawCoast=makeCoast(device,coastShader);
let sampleTime=0;
// The photo that `frame` holds now. A photo does not change while its settings do, and sending a large
// one to the GPU takes far longer than drawing the signs. Everything else that writes `frame` clears it.
let held=null;
function input(t, media, model, rot, cosmos, sceneSettings=current) {
  sampleTime=t;
  const still=!model&&kind!=='harbor'&&media instanceof HTMLImageElement;
  if(still&&held?.media===media&&held.w===canvas.width&&held.h===canvas.height)return;
  held=still?{media,w:canvas.width,h:canvas.height}:null;
  if(kind==='harbor'){
    drawCoast(t,canvas.width,canvas.height,sceneSettings,frame);
    g.bindFramebuffer(g.FRAMEBUFFER,null);
    frame.bind();
    g.texParameteri(tex2,g.TEXTURE_MIN_FILTER,g.LINEAR_MIPMAP_LINEAR);
    g.generateMipmap(tex2);g.activeTexture(g.TEXTURE0);return;
  }
  if (model) return;
  if (media) source.upload(picture(media));
  else if (model || t < 7) sceneFrame(t, model, rot);
  const w = canvas.width,
    h = canvas.height;
  frame.resize(w, h);
  drawSource({ rocks: source, t, media: cosmos ? 0 : 1, aspect: w / h }, w, h, frame.fbo);
  g.bindFramebuffer(g.FRAMEBUFFER, null);
  g.activeTexture(g.TEXTURE1);
  g.texParameteri(tex2, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR);
  g.generateMipmap(tex2);
  g.activeTexture(g.TEXTURE0);
}
// «Легенда»: the picture is relit before it is turned into signs. Every form gets a bright rim against its
// surroundings, the dark becomes empty. A file has no materials, they are guessed from its colours.
const legend=program(`#version 300 es
precision highp float;
in vec2 uv;
uniform sampler2D frame;
uniform float known,form,lift,gain,black,unit;
out vec4 frag;
float top(vec3 c){return max(c.r,max(c.g,c.b));}
void main(){
 vec4 m=textureLod(frame,uv,0.);
 vec3 c=textureLod(frame,uv,2.).rgb,wide=vec3(0.);
 float lod=max(0.,log2(unit)-.5);
 for(int i=0;i<8;i++){float a=float(i)*.7854;wide+=textureLod(frame,uv+vec2(cos(a),sin(a))*unit/vec2(textureSize(frame,0)),lod).rgb*.125;}
 float v=top(m.rgb),around=top(wide),d=v-around;
 int id=int(round(m.a*255.));
 if(known<.5){
  id=1;
  if(c.g>c.r*1.14&&c.g>c.b*1.035&&c.g>.075)id=2;
  else if(c.r>.72&&c.r>c.g*1.32&&c.b<c.g*.62)id=4;
  else if(abs(top(c)-around)<.035)id=6;
  if(v>.80&&d>.34)id=8;
 }
 float sky=known>.5?float(id==6||id==3):0.;
 float q=mix(pow(max(0.,v+d*form-.03),lift)*gain,max(0.,v-black)*1.25,sky);
 if(sky<.5)q=q>.8?.8+(q-.8)*.4:q;
 q=min(1.,q);
 frag=vec4(m.rgb*(q/max(.004,v)),float(id)/255.);
}`),relit=texture(12);
let referenceWidth = 0;
function render(style,pass="main") {
  const w = canvas.width,
    h = canvas.height;
  // Type on black: the number of columns is chosen directly, large signs first.
  // «Детализация» scales the grid around the default of photoStyle, 84 for a photo and 74 for a video.
  const typed = style.finish === 3 && !!media;
  const normal = typed ? Math.max(24, Math.round((72 + style.density * 1.9) * [.8, 1, 1.3][style.mode] *
    2 ** ((style.detail - (media instanceof HTMLVideoElement ? 74 : 84)) / 40))) : Math.max(
    2,
    Math.round(
      (photoWidth
        ? [0.86, 1, 1.14][style.mode] * photoWidth * (0.69 + 0.0105 * style.density)
        : (referenceWidth || fullSize[0])*(media instanceof HTMLVideoElement?[.82,1,1.22][style.mode]:1)) *
        (0.028 + style.detail * 0.0014),
    ),
  );
  // Keep the text grid rectangular for TXT export. Limit extra columns on tiny faces.
  const goal =
    style.focus && focusReady ? faces.reduce((n, f) => Math.max(n, 54 / Math.max(0.01, f.width)), 0) : 0;
  // Smaller signs only where the object and the faces are: that region gets twice the grid of the rest,
  // and the rest is never finer than the whole picture would be.
  const fine = typed && style.fine && pass === 'main' && !!style.focus && focusReady && isPhoto();
  const near = Math.min(photoWidth * 0.48, normal * (1.5 + 0.5 * Math.max(0, Math.min(1, (goal / normal - 1.5) / 0.5)) * style.portrait / 100));
  const cols = fine ? Math.max(12, Math.round(near / 2)) : Math.round(
    normal + (Math.max(0, Math.min(goal, normal * 2.35, photoWidth * 0.48) - normal) * style.portrait) / 100,
  );
  const rows = Math.max(2, Math.round((cols * h) / w / (1.1 + style.spacing * 0.008)));
  font(style);
  const opts = {
    grid: [cols, rows],
    contrast: 0.55 + style.contrast * 0.009,
    palette: style.palette,
    frame,
    letters,
    cells,
    descriptors,
    focusTexture,
    faceTexture,
    portrait: faces.length ? style.portrait / 100 : 0,
    features: style.features / 100,
    isStill: +isPhoto(),
    focus: focusReady ? style.focus / 100 : 0,
    bgLevel: style.background / 100,
    softness: style.softness * 0.058,
    localContrast: style.local * 0.018,
    highlights: (style.highlight - 50) * 0.008,
    boost: style.boost * 0.009,
    feather: style.feather * 0.055,
    threshold: 0.1 + style.threshold * 0.008,
    glyphCount: chars.length,
    gain: media && !style.finish ? [1, 0.976, 0.956][style.mode] : 1,
    glow: style.glow / 100,
    exposure: 2 ** ((style.exposure - 50) / 32),
    saturation: style.saturation / 50,
    edges: style.edges / 100,
    variety: style.variety / 100,
    invert: +style.invert,
    shadows: (style.shadows - 50) / 50,
    noiseCut: 0.002 + style.cut * 0.003,
  };
  if(model){
    held=null;
    if(useLocal(style)&&pass!=='text')return renderMesh(style,opts,w,h);
    if(useStage(style))renderStage(style,w,h);
    else{
      sceneFrame(sampleTime,model,rot,model.world?{...style,projection:0}:null);
      frame.resize(w,h);
      drawSource({rocks:source,t:sampleTime,media:1,aspect:w/h},w,h,frame.fbo);
    }
    g.bindFramebuffer(g.FRAMEBUFFER,null);frame.bind();
    g.texParameteri(tex2,g.TEXTURE_MIN_FILTER,g.LINEAR_MIPMAP_LINEAR);g.generateMipmap(tex2);
  }
  if(style.finish===3){
    const live=media instanceof HTMLVideoElement&&pass==='main';
    return print.draw({...opts,w,h,cells,inkLayer,fine,phrase,phraseSize,motion:pass==='main'?motionAt(sampleTime):null,stamp:sampleTime,bloom:style.base/100,split:style.palette?0:style.boost/13,
      stability:style.stability/100,night:0,
      historyId:live?(record?'render':'watch')+':'+cols+':'+rows+':'+JSON.stringify(style):''});
  }
  if(style.finish){
    const movingVideo=media instanceof HTMLVideoElement;
    const stage=useStage(style),tagged=kind==='harbor'||stage;
    const bold=style.finish===4;
    const scale=style.adaptive>0&&pass!=='text'&&pass!=='thumbnail'?2:1;
    const stamp=sampleTime;
    const historyId=movingVideo&&pass==='main'?(record?'render':'watch')+':'+cols+':'+rows+':'+JSON.stringify(style):'';
    if(bold){
      relit.resize(w,h);
      legend({frame,known:+tagged,form:style.relief/46*(tagged?1.6:1.2),lift:tagged?.95:1.12,gain:tagged?1.12:1.05,black:.07,unit:Math.min(w,h)/45},w,h,relit.fbo);
      g.bindFramebuffer(g.FRAMEBUFFER,null);relit.bind();
      g.texParameteri(tex2,g.TEXTURE_MIN_FILTER,g.LINEAR_MIPMAP_LINEAR);g.generateMipmap(tex2);
    }
    const phase=tagged?stamp*2*Math.PI/15:0;
    return surface.draw({...opts,...(bold?{frame:relit}:{}),coarse:+bold,w,h,cells,inkLayer,glyphs:glyphList,
      scale,...(stage?{rain:WEATHERS[style.weather].rain,snow:WEATHERS[style.weather].snow}:{}),time:phase,stamp,historyId,tagged:+(tagged||bold),
      wind:tagged?style.wind/100:0,water:tagged?style.water/100:0,
      structure:style.structure/100,adaptive:style.adaptive/100,relief:style.relief/100,
      night:style.finish===2?style.night/100:0,
      stability:style.stability/100,bloom:style.base/100});
  }
  cells.resize(cols,rows);
  classify(opts, cols, rows, cells.fbo);
  if (!style.base) {
    paintInk(opts, w, h);
    return [cols, rows];
  }
  inkLayer.resize(w, h);
  paintInk(opts, w, h, inkLayer.fbo);
  g.bindFramebuffer(g.FRAMEBUFFER, null);
  g.activeTexture(g.TEXTURE5);
  g.texParameteri(tex2, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR);
  g.generateMipmap(tex2);
  composite(
    { inkLayer, mediaGrade: +!!media, bloom: style.base / 100, radius: Math.max(1, Math.log2(w / cols) - 1) },
    w,
    h,
  );
  return [cols, rows];
}
