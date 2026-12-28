import type { Pool } from './resources';
import {unit, type Mat4, type Vec3} from './math';

export interface Sky3D {
  /** A full panorama, equirectangular. Cells follow the view direction. */
  cells?: readonly [number, number];
  horizon?: Vec3;
  zenith?: Vec3;
  moonDirection?: Vec3;
  /** Angular radius, in radians. Zero disables the moon. */
  moonRadius?: number;
  moonColor?: Vec3;
  clouds?: number;
  stars?: number;
  seed?: number;
  /** Horizontal cloud drift per second. */
  wind?: number;
  inkGain?: number;
}

const vert = `#version 300 es
uniform mat4 vp;
uniform vec3 eye;
out vec3 ray;
void main(){
 vec2 uv=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));
 vec2 ndc=uv*2.-1.;
 mat4 view=inverse(vp);
 vec4 p=view*vec4(ndc,0.,1.);
 ray=p.xyz-p.w*eye;
 gl_Position=vec4(ndc,1.,1.);
}`;
const frag=`#version 300 es
precision highp float;
in vec3 ray;
out vec4 outColor;
uniform vec3 horizon,zenith,moon,disk;
uniform sampler2D atlas;
uniform vec2 cells;
uniform float time,wind,radius,stars,clouds,seed,gain;
const float pi=3.14159265;
float hash(vec2 p){
 vec3 v=fract(p.xyx*vec3(.1031,.103,.0973)+seed);
 v+=dot(v,v.yzx+33.33);
 return fract((v.x+v.y)*v.z);
}
float noise(vec2 p){
 vec2 a=floor(p),b=fract(p);b=b*b*(3.-2.*b);
 return mix(mix(hash(a),hash(a+vec2(1,0)),b.x),
            mix(hash(a+vec2(0,1)),hash(a+1.),b.x),b.y);
}
void main(){
 vec3 n=normalize(ray);
 vec2 angle=vec2(atan(n.x,-n.z),asin(clamp(n.y,-1.,1.)));
 vec2 grid=(angle/vec2(2.*pi,pi)+.5)*cells;
 vec2 id=floor(grid);
 vec2 a=((id+.5)/cells-.5)*vec2(2.*pi,pi);
 vec3 d=vec3(sin(a.x)*cos(a.y),sin(a.y),-cos(a.x)*cos(a.y));
 float q=hash(id);
 float sky=smoothstep(-.03,.72,d.y);
 vec3 col=mix(horizon,zenith,pow(sky,.56));
 float cloud=0.;
 if(clouds>.0){
   vec2 p=d.xz*4.2/max(.045,d.y+.22)+vec2(time*wind,0.);
   float f=noise(p)*.49+noise(p*2.013+45.)*.28+noise(p*4.186)*.15+noise(p*8.15-18.)*.08;
   cloud=smoothstep(.42,.81,f)*clouds;
   col=mix(col,horizon*1.12,cloud);
 }
 float star=step(1.-stars*.015,q)*smoothstep(-.05,.24,d.y)*(1.-cloud);
 if(radius>.0){
   float dist=length(d-moon)/max(.0001,2.*sin(radius*.5));
   float rough=hash(id+1.);
   col+=disk*(exp(-.77*dist)*.51+exp(-4.*abs(dist-1.))*.19);
   col=mix(col,disk*(1.62-.48*rough-.57*cloud),1.-smoothstep(.95,1.04,dist));
   star*=smoothstep(1.,1.1,dist);
 }
 col+=star*mix(vec3(.73,.86,1.),vec3(1.,.74,.44),hash(id.yx))*mix(.55,1.74,hash(id-3.));
 col*=mix(.48,1.,smoothstep(-.36,.015,d.y));
 float bright=max(col.r,max(col.g,col.b));
 float factor=clamp(bright*.89+.45*hash(id.yx-5.)+.13,0.,.999);
 const float ramp[12]=float[12](14.,7.,26.,27.,13.,29.,73.,82.,88.,47.,45.,3.);
 const float highlights[9]=float[9](3.,5.,6.,32.,56.,45.,24.,47.,34.);
 float glyph=star>.0?10.:bright>.84?highlights[int(hash(id+vec2(4.,39.))*9.)]:ramp[int(factor*12.)];
 vec2 origin=vec2(mod(glyph,16.),floor(glyph/16.));
 vec2 delta=fwidth(grid);
 float lod=clamp(log2(max(.001,max(delta.x,delta.y))*32.)-.22,0.,5.);
 float pad=exp2(ceil(lod)-6.);
 float alpha=textureLod(atlas,(origin+clamp(fract(grid),vec2(pad),vec2(1.-pad)))/vec2(16.,6.),lod).r;
 outColor=vec4(col*alpha*gain,1.);
}`;

/** Draw only where opaque geometry has left the depth buffer clear. */
export function createSky(pool: Pool) {
 const g=pool.gl;
 const {use,u}=pool.program(frag,vert);
 return (cfg:Sky3D, vp:Mat4, eye:Vec3, time:number, atlas:WebGLTexture)=>{
   const cells=cfg.cells??[1056,360];
   const direction=unit(cfg.moonDirection??[-.5,.4,-1]);
   use();
   g.activeTexture(g.TEXTURE1);
   g.bindTexture(g.TEXTURE_2D,atlas);
   g.uniform1i(u('atlas'),1);
   g.uniformMatrix4fv(u('vp'),false,vp);
   g.uniform3f(u('eye'),...eye);
   g.uniform3f(u('moon'),...direction);
   g.uniform3f(u('disk'),...(cfg.moonColor??[.84,.9,1] as const));
   g.uniform3f(u('zenith'),...(cfg.zenith??[.017,.026,.097] as const));
   g.uniform3f(u('horizon'),...(cfg.horizon??[.18,.32,.49] as const));
   g.uniform2f(u('cells'),Math.max(4,Math.round(cells[0])),Math.max(2,Math.round(cells[1])));
   g.uniform1f(u('time'),time);
   g.uniform1f(u('wind'),cfg.wind??.085);
   g.uniform1f(u('clouds'),cfg.clouds??.51);
   g.uniform1f(u('stars'),cfg.stars??.64);
   g.uniform1f(u('seed'),cfg.seed??.22);
   g.uniform1f(u('radius'),cfg.moonRadius??.11);
   g.uniform1f(u('gain'),cfg.inkGain??1.35);
   g.depthMask(false);
   g.depthFunc(g.LEQUAL);
   g.drawArrays(g.TRIANGLES,0,3);
   g.depthMask(true);
   g.depthFunc(g.LESS);
   g.activeTexture(g.TEXTURE0);
 };
}
