#version 300 es
precision highp float;
uniform float t;
uniform sampler2D letters,rocks;
out vec4 frag;
mat2 rot(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
float hash(vec2 p){vec3 a=fract(p.xyx*vec3(.1031,.103,.0973));a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
float fb(vec2 p){float s=0.,k=.52;for(int i=0;i<6;i++){s+=k*noise(p);p=mat2(1.6,1.2,-1.2,1.6)*p+13.;k*=.5;}return s;}
float sat(float v){return clamp(v,0.,1.);}
float stars(vec2 p,float d){
 vec2 a=p*d,i=floor(a),u=fract(a)-.15-.7*vec2(hash(i+11.),hash(i+52.));
 float k=hash(i+9.);float r=length(u)*950./d;
 return step(.78,k)*(.5+.5*hash(i+3.))*(exp(-r*r*.8)+.22*exp(-r*.34)+step(.987,k)*.62*exp(-min(abs(u.x),abs(u.y))*800./d-r*.12));
}
vec3 sky(vec2 p){
 float a=fb(p*3.+vec2(12.,t*.012));
 float b=fb(5.*p+2.6*a);
 float band=exp(-abs(p.y-p.x*1.35+.45*a+.24)*2.1);
 vec3 c=mix(vec3(.015,.23,.5),vec3(.54,.075,.22),smoothstep(.36,.79,a))*band*pow(b,3.)*2.;
 c+=vec3(.005,.009,.027)+vec3(.72,.86,1.)*(stars(p,42.)+.52*stars(p,92.)+1.6*stars(p,17.));
 return c;
}
vec3 planet(vec2 p,vec3 c,float time){
 float r=length(p);
 vec3 l=normalize(vec3(-.72,.65,-.13));
 vec3 sun=vec3(1.,.62,.27);
 float day=sat(dot(normalize(p),l.xy));
 c+=exp(-abs(r-1.)*17.)*vec3(.15,.64,1.)*day;
 if(r<1.){
  vec3 n=vec3(p,sqrt(1.-r*r));
  vec2 u=vec2(atan(n.x,n.z)+time*.14,n.y);
  float storm=fb(u*vec2(3.,9.)+fb(u*4.)*2.);
  float a=fb(vec2(u.x*4.,u.y*47.+storm*5.));
  float b=fb(vec2(u.x*11.,u.y*174.+storm*18.));
  vec3 base=mix(vec3(.015,.11,.24),vec3(.34,.91,1.),smoothstep(.19,.73,a));
  base=mix(base,vec3(1.,.78,.53),smoothstep(.53,.69,storm));
  float nd=dot(n,l);
  float shadow=1.-.73*smoothstep(-.02,.01,n.y-.17*n.z+.34)*(1.-smoothstep(.01,.04,n.y-.17*n.z+.17));
  c=base*(b+.52)*(.052+1.55*max(0.,nd)*shadow);
  c+=vec3(.26,.86,1.)*pow(1.-n.z,3.)*(.24+2.*day);
  c+=sun*pow(day,18.)*exp(-abs(r-1.)*55.)*3.;
 }
 // Project a planar circular annulus, centered on the sphere at every angle.
 float z=p.y/.226;
 float orbit=length(vec2(p.x,z));
 float d=1.18+(orbit-1.10)*(1.21/.54);
 if(d>1.18&&d<2.39&&(p.y<0.||r>=1.)){
  float k=noise(vec2(69.*d,0.))*.46+noise(vec2(d*342.,0.))*.44+.23;
  k*=1.-.93*smoothstep(.018,.022,.052-abs(d-1.91));
  k*=smoothstep(1.18,1.55,d)*(1.-smoothstep(2.15,2.39,d));
  k*=.68+.32*smoothstep(-.93,-.62,p.y+p.x*-.72);
  c=mix(c,mix(vec3(.48,.78,1.),vec3(1.,.76,.46),noise(vec2(d*4.,.1)))*k*1.55,sat(2.*k));
 }
 return c;
}
vec3 hole(vec2 p){
 float r=length(p),a=atan(p.y,p.x);
 vec2 q=p*(1.-.92/max(.01,r*r));
 vec3 c=sky(q*.36+vec2(.01*t,4.));
 vec3 gold=vec3(1.,.27,.048),ice=vec3(.26,.58,1.);
 float tilt=.19+.12*sin(t*.71);
 float h=p.y;
 float rad=length(vec2(p.x,h/tilt));
 float lens=r-1.;
 // The far side of each orbit is lifted by lensing. Solve its projected
 // ellipse for the same orbital radius used by the near side at both limbs.
 float lo=abs(p.x),hi=max(14.,lo+1.);
 float slope=.16+.55*tilt;
 for(int k=0;k<15;k++){
   float orbit=(lo+hi)*.5;
   float height=min(orbit,1.42+slope*(orbit-1.42));
   float y=height*sqrt(max(0.,1.-p.x*p.x/(orbit*orbit)));
   if(y<h)lo=orbit;else hi=orbit;
 }
 float farD=(lo+hi)*.5;
 float back=h>=0.?farD:rad;
 float projectedHeight=min(farD,1.42+slope*(farD-1.42));
 float phi=atan(p.x,h/(h>=0.?projectedHeight/farD:tilt));
 float side=.76-.35*sin(a+.95);
 c+=gold*.25*exp(-abs(lens)*1.44)*side;
 if(r<1.)c=vec3(.001,.002,.006);
 for(int j=0;j<2;j++){
  float d=j==0?back:length(vec2(p.x,(r-.958)/.096));
  float vis=j==0?1.:.64*smoothstep(0.,.135,-h)*smoothstep(1.,1.06,r)*(1.-smoothstep(1.65,2.6,r));
  float ang=j==0?phi:atan(p.x,abs(h)+.05);
  float phase=ang+3.4*log(max(d,1.))-(t-7.)*1.85/pow(max(d,1.),.91);
  float spiral=.5+.5*cos(6.*phase);
  float lane=d+.044*sin(3.*phase)+.013*sin(9.*phase);
  float gas=fb(vec2(3.*sin(phase),lane*18.+.55*cos(phase)));
  float bands=noise(vec2(lane*88.+gas*1.4,cos(phase)));
  float power=vis*smoothstep(1.21,1.56,d)*exp(-max(0.,d-1.66)*.54);
  power*=1.-smoothstep(8.,13.,d);
  power*=.52+.45*spiral+.45*pow(spiral,7.);
  vec3 heat=mix(vec3(1.,.18,.026),vec3(1.,.92,.58),sat(1.34-.39*d+.75*(gas-.5)));
  c+=heat*power*(.35+gas*gas*4.8+bands*.95)*(1.36-.61*sin(ang));
 }
 c+=vec3(1.,.76,.42)*exp(-abs(lens)*160.)*2.9+gold*exp(-abs(lens)*23.)*.52;
 c+=gold*exp(-abs(h)*4.)*smoothstep(.84,1.4,abs(p.x))*.56;
 return c;
}
vec3 field(vec2 uv){

 vec2 p=(uv-.5)*vec2(1.,1.777778);
 float warp=smoothstep(4.85,6.86,t)*(1.-smoothstep(7.05,8.35,t));
 vec3 c;
 if(t<7.){
  float k=t/7.;
  vec2 q=rot(.36-.23*k)*(p+vec2(.16-.24*k,.075-.09*k));
  float zoom=.39-.158*smoothstep(-.8,6.7,t);
  c=planet(q/zoom,sky(p+vec2(k*.17,k*.055)),t);
  vec2 m=(p-vec2(.34-.14*t,.42-.062*t))/.069;
  float d=length(m);
  if(d<1.){
    vec3 n=vec3(m,sqrt(1.-d*d));
    c=vec3(.88,.77,.61)*(.025+max(dot(n,normalize(vec3(-.7,.6,-.13))),0.))*(.21+fb(m*5.+t*.05));
    c+=vec3(.17,.3,.43)*pow(1.-n.z,3.);
  }
  vec3 rock=texture(rocks,vec2(uv.x,1.-uv.y)).rgb;
  if(max(rock.r,max(rock.g,rock.b))>.001)c=rock;
 }else{
  float k=(t-7.)/8.;
  float size=.108+.215*smoothstep(0.,1.,k)+.43*pow(k,9.);
  c=hole(rot(-.32+.59*k)*(p-vec2(.067*(1.-k),.043*sin(k*5.)))/size);
 }
 float r=length(p);
 if(warp>0.){
  float a=atan(p.y,p.x);
  float strip=0.;
  for(int i=0;i<3;i++){
   float n=float(i);
   vec2 st=vec2(a*128.+n*78.,log(r+.001)*2.-t*(4.+n*2.));
   float f=hash(floor(st));
   strip+=step(.79,f)*pow(1.-abs(fract(st.x)*2.-1.),3.)*pow(sin(fract(st.y)*3.14159),3.);
  }
  c=mix(c,vec3(.025,.075,.23)*(.5+2.*r),warp);
  c+=vec3(.45,.81,1.)*strip*warp*min(4.,r*8.);
  c+=vec3(.8,.96,1.)*exp(-abs(t-7.)*8.)*(3.+exp(-r*4.)*6.);
 }

 return max(c,vec3(0.))*(1.-.32*r*r);
}
// RGBA8 data grid. RGB stores ink colour and A the character number.
void main(){
 vec2 cell=floor(gl_FragCoord.xy);
 vec3 mean=vec3(0.),peak=vec3(0.);
 for(int y=0;y<6;y++)for(int x=0;x<6;x++){
   vec2 st=(cell+(vec2(x,y)+.5)/6.)/vec2(108.,128.);
   vec3 c=field(st);
   mean+=c/36.;
   peak=max(peak,c);
 }
 float v=hash(cell);
 vec3 color=mix(mean,peak,t<7.?.19:.115);
 if(peak.b>mean.b*2.7 && peak.b>.32) color+=peak*.30;

 float l=dot(color,vec3(.29,.59,.12));
 float density=1.-exp(-1.29*pow(l,.71));
 float variety=.12*(v-.5)+.086*sin(t*2.35+v*61.+l*1.35);
 float id=floor(clamp(density+variety,.0,.999)*64.);
 if(l<.023)id=0.;
 if(l>.046)id=max(2.,id);
 if(l>1.12)id=43.+floor(21.*fract(v+.12*sin(t*2.+v*29.)+.12*density));
 vec3 rgb=pow(1.-exp(-color*vec3(2.85,1.92,1.76)),vec3(.77));
 rgb*=smoothstep(0.,.55,t)*(1.-smoothstep(14.25,14.98,t));
 frag=vec4(rgb,id/255.);
}
