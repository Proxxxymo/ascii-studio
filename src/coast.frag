#version 300 es
precision highp float;
in vec2 uv;
out vec4 frag;
uniform sampler2D island,surfaces;
uniform float angle,aspect,wind,water,beacon;
const float TAU=6.28318530718;
const vec2 lamp=vec2(655.,620.);
const vec2 light=vec2(1081.,229.);
const vec2 moon=vec2(567.,245.);
float h(vec2 p){
 vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));
 q+=dot(q,q.yzx+33.33);
 return fract((q.x+q.y)*q.z);
}
float noise(vec2 p){
 vec2 i=floor(p),f=fract(p);
 f=f*f*(3.-2.*f);
 return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);
}
float fb(vec2 p){
 float s=0.;
 mat2 m=mat2(1.71,1.08,-1.08,1.71);
 float amp=.52;
 for(int k=0;k<5;k++){s+=noise(p)*amp;p=m*p+43.1;amp*=.495;}
 return s;
}
float sq(float x){return x*x;}
vec2 at(vec2 p){return (p+vec2(400.,300.))/vec2(2400.,1600.);}
float motes(vec2 p,float dx,float dy){
 vec2 v=p/vec2(dx,dy),i=floor(v);
 vec2 center=vec2(h(i),h(i+46.))*.66+.17;
 float seed=h(i+107.);
 vec2 r=vec2(dx,dy)*(fract(v)-center);
 float halo=1.-smoothstep(.15,2.+seed*2.,length(r));
 return halo*(.26+.74*seed)*(.74+.26*sin(4.*angle+TAU*seed));
}
float ridge(float x,float phase){
 return fb(vec2(x*.0041+phase,phase))*232.+noise(vec2(x*.029,phase))*16.;
}
vec3 sky(vec2 p,out float tag){
 tag=6.;
 float f=clamp(p.y/500.,.0,1.);
 vec3 sky=mix(vec3(.019,.028,.075),vec3(.24,.45,.57),pow(f,1.84));
 float dm=length(p-moon);
 vec2 orbit=vec2(cos(angle),sin(angle));
 float haze=fb(p*vec2(.004,.012)+orbit*.19);
 float streak=fb(p*vec2(.0038,.024)-orbit*.37);
 sky+=vec3(.11,.18,.26)*smoothstep(.39,.8,haze)*.54;
 sky+=vec3(.52,.61,.58)*(.32*exp(-dm/202.)+.47*exp(-abs(dm-99.)/40.));
 float stars=1.36*motes(p,46.,39.)+1.49*motes(p+45.,98.,82.);
 sky+=vec3(.83,.93,1.)*stars;
 if(stars>.16)tag=8.;
 if(dm<100.){
   vec2 r=(p-moon)/100.;
   float crater=fb(r*4.+56.);
   float broken=smoothstep(.35,.62,crater)*smoothstep(.28,.65,fb(r*9.));
   sky=vec3(.89,.954,.91)*(.99-.16*broken+.09*pow(dm/100.,8.));
   sky+=vec3(.11,.05,.0)*r.y;
   tag=1.;
 }
 float veil=smoothstep(.49,.74,streak+.09*haze)*smoothstep(68.,338.,p.y);
 sky=mix(sky,vec3(.235,.344,.479)*(.8+haze),veil*.75);
 // Receding ridges cut the disk progressively. Each plane has its own skyline.
 if(p.y>224.){
   for(int i=0;i<3;i++){
    float s=float(i);
    float y=447.+s*58.-ridge(p.x+314.*s,3.+s*89.)-18.*noise(vec2(p.x*.071,s));
    y-=abs(p.x-700.)*(.032+.095*s);
    float dx=p.x*.15;
    float trees=(1.-abs(fract(dx)-.5)*2.)*h(vec2(floor(dx),s))*(2.+s*6.);
    if(p.y>y-trees){
      float glow=pow(clamp((p.y-y)*.006,0.,1.),1.8);
      float rim=exp(-abs(p.y-y)/37.);
      vec3 mountain=mix(vec3(.13,.25,.35),vec3(.022,.058,.097),s*.5);
      float face=noise(vec2((p.x+p.y*.53)*.031,p.y*.009));
      float snow=(1.-smoothstep(4.,38.,p.y-y))*smoothstep(.37,.84,face)*max(0.,1.-.51*s);
      sky=mountain*(.47+.28*haze+.43*face+.22*rim)+vec3(.28,.42,.49)*glow+vec3(.35,.52,.62)*snow;
      if(p.y<y)sky*=.81;
      tag=p.y<y+9.?2.:1.;
    }
   }
 }
 float mist=smoothstep(414.,522.,p.y);
 return mix(sky,vec3(.35,.52,.61)*(.54+.68*streak),mist*.72);
}
vec3 sea(vec2 p){
 float z=max(.001,(p.y-508.)/500.);
 vec2 loop=vec2(cos(angle),sin(angle));
 float drift=water*(sin(angle*3.+p.y*.083)*.33+sin(angle*5.+p.x*.011)*.21);
 float band=noise(vec2(p.x*.007,p.y*.08)+loop*.7*water);
 float n=noise(vec2(p.x*.041,p.y*.36)+vec2(drift,-drift*.7));
 float wave=sin(p.y*.50+band*6.+n*1.72+3.*angle*step(.01,water));
 wave=mix(sin(p.y*.50+band*6.+n*1.72),wave,water);
 float glint=pow(max(0.,wave),3.)*(.3+.7*n);
 float sparkle=smoothstep(.48,.91,n)*.9;
 float scatter=sin(p.x*.021+p.y*.016)*19.+(n-.5)*(90.+85.*z);
 float moonPath=exp(-sq((p.x-moon.x+scatter)/(88.+176.*z)));
 vec3 c=mix(vec3(.089,.207,.28),vec3(.015,.042,.080),smoothstep(.0,.54,z));
 c*=.53+.66*band+.33*wave;
 c+=vec3(.44,.77,.84)*(.22+moonPath)*(.09*band+1.14*glint+.39*sparkle);
 float sweep=exp(-sq((p.x-light.x+scatter)/(34.+126.*z)));
 c+=vec3(1.,.51,.18)*sweep*(.07+glint*1.65+sparkle*.64)*beacon;
 vec2 mirror=vec2(p.x+scatter*.68,1338.-p.y+wave*7.);
 vec4 refl=texture(island,at(mirror));
 c=mix(c,refl.rgb*vec3(.38,.53,.74)+.05*glint,refl.a*.68*smoothstep(639.,747.,p.y));
 return c;
}
void main(){
 float view=max(1000.,866./aspect);
 vec2 p=vec2(800.,500.)+vec2((uv.x-.5)*aspect,.5-uv.y)*view;
 if(p.y< -282.)p.y=-282.;
 float tag=3.;
 vec3 c=vec3(0.);
 vec4 geo=texture(island,at(p));
 vec4 data=texture(surfaces,at(p));
 float mat=round(data.r*255./16.);
 // Only flexible materials participate in wind. Static masonry and helmets do not move.
 if(mat==2.||mat==5.){
   float amt=mat==5.?smoothstep(0.,112.,(p.x>800.?1081.:584.)-p.x):1.;
   vec2 gust=vec2(sin(p.y*.031+p.x*.018-angle*3.)+sin(p.y*.063+p.x*.01-angle*5.)*.46,0.);
   if(mat==5.)gust=vec2(1.,4.7*sin(angle*4.+p.x*.051)+1.4*cos(angle*8.+p.x*.073))*amt;
   vec2 q=at(p+gust*wind*(mat==5.?1.:3.2));
   vec4 displaced=texture(surfaces,q);
   if(abs(displaced.r-data.r)<.017&&displaced.a>.5){geo=texture(island,q);data=displaced;}
 }
 if(geo.a<.999){
   if(p.y<508.)c=sky(p,tag);else c=sea(p);
 }
 if(geo.a>.1){
   float z=data.g;
   float lightCloud=noise(p*.009+vec2(cos(angle),sin(angle))*.24);
   vec3 base=geo.rgb*(.82+.31*lightCloud);
   float rock=fb(p*vec2(.027,.045));
   base*=.79+.41*rock;
   if(mat==2.){
     float tufts=fb(p*vec2(.020,.034));
     base*=.26+tufts*tufts*2.0+.27*noise(p*.30);
     base+=vec3(.12,.25,.21)*smoothstep(.62,.85,tufts)*rock;
   }
   vec3 fog=vec3(.22,.35,.47)*(.66+lightCloud*.48);
   float fogWeight=.18*z*z;
   base=mix(base,fog,fogWeight*(1.-data.b));
   float shadow=1.-.26*smoothstep(700.,1080.,p.y);
   c=mix(c,base*shadow,geo.a);
   if(geo.a>.48)tag=clamp(mat,0.,13.);
 }
 // Turning Fresnel beam in the distant air, with occlusion from foreground silhouettes.
 vec2 q=p-light;
 float angleBeam=cos(2.*angle+.42);
 float ray=exp(-sq((q.y-q.x*(.14+.126*sin(2.*angle)))/(14.+abs(q.x)*.091)));
 float haze=noise(p*vec2(.006,.029)+vec2(cos(angle),sin(angle))*.52);
 float cone=ray*exp(-abs(q.x)/470.)*(.35+.76*haze);
 cone*=mix(.12,1.,smoothstep(.0,1.,-sign(q.x)*angleBeam));
 float visibility=1.-geo.a*(1.-smoothstep(.42,.78,data.g))*.96;
 float dl=length(q);
 float lamplight=1.+.081*sin(7.*angle)+.059*sin(17.*angle+.6)+.036*sin(29.*angle+.8);
 vec3 gold=vec3(1.,.36,.063);
 c+=gold*beacon*(visibility*cone*.89+exp(-dl/60.)*.58+exp(-dl/17.)*1.4);
 vec2 hand=p-lamp;
 float dist=length(hand);
 c*=1.-.64*exp(-sq(dist/100.))*(1.-geo.a);
 c+=gold*lamplight*(exp(-dist/42.)*.69+exp(-dist/11.)*1.93)*(.72+.28*geo.a);
 vec2 bridge=vec2(p.x-653.,p.y-642.+(p.x-653.)*.32);
 if(bridge.x>-40.&&bridge.x<355.){
    float d=length(vec2(mod(bridge.x+50.,100.)-50.,bridge.y));
    c+=gold*(exp(-d/14.)*.87+exp(-d/5.)*.9);
 }
 vec2 village=vec2(p.x-1090.,p.y-510.);
 c+=vec3(.23,.084,.013)*exp(-dot(village*village,vec2(.000053,.00053)))*(.67+noise(p*.03));
 c*=.81+.19*smoothstep(-5.,270.,min(p.x,1600.-p.x));
 c+=vec3(.59,.245,.042)*exp(-length((p-vec2(603.,754.))*vec2(.79,1.6))/54.)*lamplight;
 c+=vec3(1.,.49,.079)*data.b*lamplight*.42;
 // A flock drifts over the headland. A periodic path keeps the exported loop seamless.
 if(p.y<410.&&p.y>95.){
   for(int i=0;i<7;i++){
    float j=float(i);
    float x=mod(2150.*(angle/TAU)+j*46.+436.,2150.)-271.;
    vec2 b=p-vec2(x,304.+j*8.-sin(x*.0041+j*.41)*32.);
    if(abs(b.x)<11.&&abs(b.y)<13.){
      float d=abs(b.x)/11.;
      float v=abs(b.y-(sin(angle*31.+j*2.)*6.-3.)*d+sin(d*3.14)*3.);
      c*=.11+.89*smoothstep(1.,3.,v);
    }
   }
 }
 if(p.y>472.){
   float sine=TAU*h(floor(p/68.));
   float spark=1.8*motes(p+vec2(8.*cos(2.*angle+sine),11.*sin(3.*angle+sine)),68.,68.);
   spark*=smoothstep(472.,670.,p.y)*(.52+.48*sin(angle*5.+sine*8.));
   c+=vec3(1.,.76,.29)*spark*1.21;
   if(spark>.14)tag=8.;
 }
 // Soft shoulder in the radiance buffer; keep hot glass distinct from the beam.
 vec3 shoulder=max(c-.69,vec3(0.));
 c=min(c,vec3(.69))+.31*(1.-exp(-shoulder/.39));
 if(tag==4.)c.gb*=vec2(.82,.56);
 frag=vec4(clamp(c,0.,1.),tag/255.);
}
