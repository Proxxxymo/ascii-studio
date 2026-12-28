import {asciiDevice,make,glyphAtlas} from './device.js';
import {makeSurface} from './field.js';
import {makePrint} from './print.js';
/** Public, DOM-independent until create(). The host owns the render loop and canvas.
 * The renderer owns a dedicated WebGL2 context. The source can be a canvas, a
 * decoded image, a bitmap or a video. A second canvas can carry material IDs.
 */
function create(canvas, initial={}) {
  const g=canvas.getContext('webgl2',{alpha:false, antialias:false,preserveDrawingBuffer:true});
  if(!g)throw Error('WebGL 2 is required');
  let device,source,frame,cells,letters,inkLayer,desc,regions,surface,print,buildFont,upload;
  let frameInfo=null;
  let closed=false,lost=false,activeOptions={...initial},sourceObject=null;
  const allocate=()=>{
    device=asciiDevice(g);
    const {texture,program}=device;
    g.disable(g.DITHER);
    source=texture(0);frame=texture(1);cells=texture(2,g.NEAREST);letters=texture(3);
    desc=texture(4,g.NEAREST);inkLayer=texture(5);regions=texture(6,g.NEAREST);
    regions.upload(make(1,1));
    surface=makeSurface(device);print=makePrint(device);buildFont=glyphAtlas(g,letters,desc);
    upload=program(`#version 300 es
precision highp float;
uniform sampler2D source,regions;
uniform float mapped;
in vec2 uv;
out vec4 frag;
void main(){
 vec2 q=vec2(uv.x,1.-uv.y);
 vec4 value=texture(source,q);
 float id=mapped>.5?texture(regions,q).r:0.;
 frag=vec4(value.rgb*value.a,id);
}`);
  };
  const lose=e=>{e.preventDefault();lost=true; frameInfo=null;sourceObject=null};
  const restore=()=>{allocate();lost=false};
  try{allocate()}catch(e){device?.dispose();throw e}
  canvas.addEventListener('webglcontextlost',lose);canvas.addEventListener('webglcontextrestored',restore);
  function draw(input, params={}){
    if(closed||lost||g.isContextLost())throw Error('ASCII surface is unavailable');
    if(!input||input===canvas)throw Error('Supply a separate source surface');
    const config={...activeOptions,...params};
    const w=g.drawingBufferWidth,h=g.drawingBufferHeight;
    const clamp=(v,n,min=0,max=1)=>Number.isFinite(v)?Math.max(min,Math.min(max,v)):n;
    const cols=Math.round(clamp(config.columns,Math.min(240,Math.max(4,w/7)),2,1024));
    const rows=Math.max(2,Math.min(1024,Math.round(cols*h/w/clamp(config.cellAspect,1.45,.65,2.4))));
    const typed=config.look==='type';
    const time=clamp(config.time,0,0,1e9),adaptive=typed?0:clamp(config.adaptive,.64);
    const font=config.font||'Consolas';
    const symbols=typeof config.chars==='string'?config.chars.replace(/[^ -~]/g,'').trim():'';
    const glyphs=buildFont({font,set:symbols?'custom':typed?'ink':'classic',symbols,tall:!typed,weight:clamp(config.weight,52,1,100)});
    const stream=config.stream??input;
    if(sourceObject!==stream){surface.reset();print.reset();sourceObject=stream}
    const moving=!!config.motion,hasMap=!!config.materials;
    const scale=adaptive>0?2:1,stability=clamp(config.stability,.66);
    source.upload(input);
    if(hasMap)regions.upload(config.materials);
    frame.resize(w,h);
    upload({source,regions,mapped:+hasMap},w,h,frame.fbo);
    g.bindFramebuffer(g.FRAMEBUFFER,null);frame.bind();
    g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.LINEAR_MIPMAP_LINEAR);
    g.generateMipmap(g.TEXTURE_2D);
    const historyId=moving?[w,h,cols,rows,scale,adaptive,hasMap,config.palette,config.night,config.structure,config.chars,stability].join(':'):'';
    if(typed){
      print.draw({w,h,grid:[cols,rows],frame,cells,letters,descriptors:desc,inkLayer,glyphCount:glyphs.length,focusTexture:regions,
        contrast:clamp(config.contrast,1,.5,1.6),exposure:clamp(config.exposure,1,.05,4),shadows:clamp(config.shadows,0,-1,1),
        saturation:clamp(config.saturation,1,0,2),palette:Math.round(clamp(config.palette,0,0,4)),invert:+!!config.invert,
        noiseCut:clamp(config.cut,.006,0,.3),edges:clamp(config.edges,.62),variety:clamp(config.variety,.4),localContrast:clamp(config.local,.3),
        highlights:0,isStill:0,focus:0,bgLevel:1,feather:0,threshold:.5,night:clamp(config.night,0),split:config.palette?0:1,
        glow:clamp(config.glow,.4),bloom:clamp(config.bloom,0),stability,stamp:time,historyId:historyId&&historyId+config.exposure+config.contrast});
      frameInfo={columns:cols,rows,maxColumns:cols,maxRows:rows,alphabet:glyphs.map(k=>k.ch).join(''),typed};
      return {columns:cols,rows,maxColumns:cols,maxRows:rows};
    }
    const size=surface.draw({w,h,grid:[cols,rows],scale,frame,cells,letters,descriptors:desc,inkLayer,glyphs,
      tagged:+hasMap,coarse:+!!config.coarse,wind:clamp(config.wind,0),water:clamp(config.water,0),
      structure:clamp(config.structure,.84),relief:clamp(config.relief,.46),night:clamp(config.night,0),
      adaptive,glow:clamp(config.glow,.55),bloom:clamp(config.bloom,.14),gain:1,
      palette:Math.round(clamp(config.palette,0,0,4)),saturation:clamp(config.saturation,1,0,2),
      exposure:clamp(config.exposure,1,.05,4),shadows:clamp(config.shadows,.14,-1,1),
      contrast:clamp(config.contrast,1,.5,1.6),noiseCut:clamp(config.cut,.006,0,.3),
      edges:clamp(config.edges,.74),variety:clamp(config.variety,.49),invert:+!!config.invert,
      isStill:+!moving,focus:0,faceTexture:regions,focusTexture:regions,features:0,highlight:0,highlights:.065,
      localContrast:clamp(config.local,.45),boost:0,portrait:0,bgLevel:1,softness:0,feather:0,threshold:.5,
      time,stamp:time,stability,historyId});
    const dims={columns:cols,rows,maxColumns:size[0],maxRows:size[1]};
    frameInfo={...dims,alphabet:glyphs.map(k=>k.ch).join('')};
    return dims;
  }
  // Explicit readback only. Top row first, with glyph index in byte 3.
  function readCells(){
    if(!frameInfo||closed||lost)throw Error('Draw a frame before reading cells');
    const {typed,...info}=frameInfo,{maxColumns:w,maxRows:h,columns,rows}=info;
    const fetch=(tex,x,y)=>{
      const stride=x*4;
      const buffer=new Uint8Array(stride*y),out=new Uint8Array(stride*y);
      g.bindFramebuffer(g.FRAMEBUFFER,tex.fbo);
      g.readPixels(0,0,x,y,g.RGBA,g.UNSIGNED_BYTE,buffer);
      g.bindFramebuffer(g.FRAMEBUFFER,null);
      for(let j=0;j<y;j++)out.set(buffer.subarray(j*stride,(j+1)*stride),(y-1-j)*stride);
      return out;
    };
    const rgba=fetch(cells,w,h);
    const split=new Uint8Array(columns*rows),materials=new Uint8Array(columns*rows);
    if(typed)return {...info,rgba,split,materials};
    const field=fetch(surface.layout,columns,rows);
    for(let i=0;i<split.length;i++){split[i]=+(field[i*4]>0);materials[i]=field[4*i+1]}
    return {...info,rgba,split,materials};
  }
  return {draw,readCells,reset(){surface.reset();print.reset()},set(options){activeOptions={...activeOptions,...options};surface.reset();print.reset()},
    destroy(){
     if(closed)return;
     closed=true;sourceObject=null;activeOptions={};
     canvas.removeEventListener('webglcontextlost',lose);canvas.removeEventListener('webglcontextrestored',restore);
     if(!lost)device.dispose()
    }
  };
}
const materialIds=Object.freeze({neutral:0,stone:1,foliage:2,water:3,fire:4,cloth:5,mist:6,metal:7,spark:8,horizontal:9,vertical:10,rising:11,falling:12,roof:13});

export {create,materialIds};
