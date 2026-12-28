#version 300 es
precision highp float;
in vec2 uv;
out vec4 frag;
uniform sampler2D scene,mirror;
uniform vec3 moon,eye,ahead,right,up,lamp0,lamp1,lamp2,lamp3,lamp4,lamp5,lamp6,lamp7;
uniform float lens,aspect,angle,water,wind,fog,torch,lake,flies,rain,cloud,flash,boltAt,bolt;
const float TAU=6.28318530718;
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
float zigzag(float y,float s){float i=floor(y);return mix(h(vec2(i,s)),h(vec2(i+1.,s)),y-i)-.5;}
float fb(vec2 p){
 float s=0.,amp=.52;
 mat2 m=mat2(1.71,1.08,-1.08,1.71);
 for(int k=0;k<5;k++){s+=noise(p)*amp;p=m*p+43.1;amp*=.495;}
 return s;
}
float kindAt(sampler2D s,vec2 p){return round(255.*(1.-texture(s,p).a));}
// Smoothing blends two numbers on a contour. Such a pixel takes the material of its neighbour.
float materialAt(sampler2D s,vec2 p){
 vec2 d=2./vec2(textureSize(s,0));
 float k=kindAt(s,p),a=kindAt(s,p+vec2(d.x,0.)),b=kindAt(s,p-vec2(d.x,0.)),c=kindAt(s,p+vec2(0.,d.y)),e=kindAt(s,p-vec2(0.,d.y));
 if(k==a||k==b||k==c||k==e)return k;
 return a==c||a==e?a:b;
}
vec3 sky(vec3 d,float sharp,out float tag){
 tag=6.;
 float y=max(d.y,0.);
 vec2 round2=normalize(d.xz+1e-5);
 vec3 c=mix(vec3(.17,.31,.41),vec3(.018,.028,.078),pow(clamp(y*2.05,0.,1.),.62));
 vec2 loop=vec2(cos(angle),sin(angle));
 vec2 plane=d.xz/(y+.22);
 float haze=fb(plane*.95+loop*.10),streak=fb(plane*vec2(.7,2.3)-loop*.16+7.);
 c+=vec3(.09,.15,.23)*smoothstep(.40,.80,haze)*.62;
 float a=acos(clamp(dot(d,moon),-1.,1.));
 c+=vec3(.50,.61,.62)*(.30*exp(-a/.17)+.40*exp(-max(0.,a-.074)/.035));
 // Stars live on a fixed grid of directions.
 if(sharp>.5){
  vec2 g=vec2(atan(d.x,-d.z)*21.,d.y*25.);
  for(int i=0;i<2;i++){
   vec2 id=floor(g),r=fract(g)-(vec2(h(id+float(i)*7.),h(id+31.))*.7+.15);
   float s=h(id+77.),star=(1.-smoothstep(.012,.032+.026*s,length(r)))*step(.35,s)*(.55+.45*sin(angle*4.+s*TAU))*smoothstep(.05,.2,y);
   c+=vec3(.82,.92,1.)*star;
   if(star>.22)tag=8.;
   g=g*.57+19.3;
  }
 }
 if(a<.074){
  vec3 side=normalize(cross(moon,vec3(0.,1.,0.)));
  vec2 r=vec2(dot(d,side),dot(d,cross(side,moon)))/.074;
  float crater=fb(r*3.1+56.),broken=smoothstep(.35,.62,crater)*smoothstep(.28,.65,fb(r*8.));
  c=vec3(.90,.95,.90)*(1.-.20*broken)-vec3(.0,.02,.05)*r.y;
  tag=1.;
 }
 float veil=smoothstep(.50,.78,streak+.08*haze)*(1.-smoothstep(.10,.60,y));
 c=mix(c,vec3(.20,.30,.42)*(.8+haze),veil*.62);
 if(cloud>0.){
  float cover=clamp(cloud*(.50+.75*haze+.35*streak),0.,.97);
  c=mix(c,mix(vec3(.030,.045,.070),vec3(.15,.20,.27),streak*haze*1.7),cover);
  if(cover>.55)tag=6.;
 }
 c+=vec3(.42,.55,.80)*flash*(.12+haze*haze*1.5);
 if(bolt>0.&&d.y<.62){
  // The fork of a lightning: one broken line and two shorter branches.
  float az=atan(d.x,-d.z)-boltAt,seed=boltAt*7.+3.,bend=zigzag(d.y*13.,seed)*.17+zigzag(d.y*47.,seed+5.)*.045+zigzag(d.y*130.,seed+8.)*.014;
  float line=1.-smoothstep(.002,.007,abs(az-bend));
  for(int i=0;i<2;i++){
   float from=.44-.17*float(i),side=i==0?1.:-1.,run=from-d.y;
   if(run>0.&&run<.2)line=max(line,(1.-smoothstep(.001,.005,abs(az-bend-side*(run*.7+zigzag(d.y*41.,seed+9.+side)*.05*smoothstep(0.,.03,run)))))*(1.-run*4.));
  }
  c+=vec3(.55,.70,1.)*exp(-abs(az-bend)*13.)*.35*bolt;
  if(line>.3){c=vec3(.93,.97,1.);tag=8.;}
 }
 // Three mountain ranges, each with its own skyline and paler with distance.
 for(int i=0;i<3;i++){
  float s=float(i);
  vec2 q=round2*(3.1+s*1.9)+s*17.;
  float top=(.155-.045*s)*fb(q*1.35)*1.9-.018+.012*noise(q*19.);
  float trees=s*.0035*(1.-abs(fract(atan(d.x,-d.z)*(70.+s*35.))-.5)*2.);
  if(d.y<top+trees){
   float az=atan(d.x,-d.z),rock=fb(vec2(az*31.+d.y*44.,d.y*52.-az*9.)),face=mix(noise(vec2(az*26.+d.y*31.,d.y*24.)),rock,.62);
   float snow=(1.-smoothstep(.004,.062,top-d.y))*smoothstep(.40,.62,face)*max(0.,1.-.55*s);
   float low=clamp((top-d.y)/max(.02,top),0.,1.);
   c=mix(vec3(.060,.125,.19),vec3(.012,.034,.056),s*.5)*(.55+.62*face)+vec3(.20,.34,.43)*snow+vec3(.13,.22,.28)*low*low*(1.-.25*s);
   tag=top-d.y<.012&&s>.5?2.:1.;
  }
 }
 float mist=exp(-max(d.y,0.)*17.)*(.42+.75*streak);
 return mix(c,vec3(.27,.41,.50)*(.62+.62*streak),clamp(mist*(.35+fog*8.),0.,.88));
}
// Light scattered around a lamp, seen from the eye along the ray.
float halo(vec3 d,vec3 lamp,float reach){
 vec3 v=lamp-eye;
 float along=max(0.,dot(v,d)),away=length(v-d*along);
 return reach*(exp(-away/.09)*1.15+exp(-away/.40)*.42+exp(-away/1.3)*.10);
}
float halos(vec3 d){
 return halo(d,lamp0,1.)+halo(d,lamp1,1.)*.85+halo(d,lamp2,1.)*.8+halo(d,lamp3,1.)*.8+halo(d,lamp4,1.)*.7+halo(d,lamp5,1.)*.7+halo(d,lamp6,1.)*.7+halo(d,lamp7,1.)*.7;
}
vec3 sea(vec2 st,vec3 d,out float tag){
 tag=3.;
 float far=-eye.y/min(d.y,-.0015);
 vec3 p=eye+d*far;
 vec2 loop=vec2(cos(angle),sin(angle));
 float calm=1./(1.+far*.055);
 float n=noise(p.xz*vec2(1.3,4.6)+loop*1.1*water),m=noise(p.xz*vec2(3.1,11.)-loop.yx*1.7*water+9.);
 float wave=(n-.5)*.9+(m-.5)*.6;
 float slope=wave*(.35+.65*water);
 // Every drop leaves a ring.
 if(rain>0.&&far<16.){
  vec2 q=p.xz*2.6,id=floor(q),r=fract(q)-.5-(vec2(h(id),h(id+9.))-.5)*.4;
  float life=fract(angle/TAU*(17.+floor(h(id+4.)*9.))+h(id+21.)),ring=(1.-smoothstep(.0,.07,abs(length(r)-life*.30)))*(1.-life);
  slope+=ring*rain*.9;n+=ring*rain*.55;
 }
 // Ripples lift the reflected ray and stretch every light into a path.
 vec3 r=normalize(vec3(d.x+slope*.05,-d.y+abs(slope)*.10,d.z+slope*.03));
 float unused;
 vec3 above=sky(r,0.,unused);
 vec3 c=above*vec3(.42,.55,.66)+vec3(.010,.028,.046);
 vec2 shift=vec2(slope*.011,slope*.055)*calm;
 vec3 body=vec3(0.);float solid=0.;
 for(int i=0;i<4;i++){
  vec2 q=st+shift+vec2(0.,(float(i)-1.5)*.0065*(.4+water)*calm);
  vec4 s=texture(mirror,clamp(q,vec2(.001),vec2(.999)));
  float on=step(.5,round(255.*(1.-s.a)));
  body+=s.rgb*on;solid+=on;
 }
 if(solid>0.)c=mix(c,body/solid*vec3(.62,.72,.82)+vec3(.006,.014,.024),solid*.25*.86);
 float glint=smoothstep(.60,.86,n*.55+m*.55);
 float path=exp(-pow(abs(atan(r.x,-r.z)-atan(moon.x,-moon.z))/(.085+.10*abs(slope)),1.6));
 c+=vec3(.50,.68,.72)*path*(1.-solid*.23)*(.20+glint*1.35)*smoothstep(0.,.4,far*.05);
 c+=vec3(.10,.19,.25)*glint*(.25+.5*calm);
 c*=.82+.36*n;
 float edge=clamp(far*(.012+fog*.32)-.22,0.,.86);
 return mix(c,vec3(.23,.36,.45)*(.70+.45*fb(vec2(atan(d.x,-d.z)*5.,far*.02)+loop*.2)),edge);
}
void main(){
 vec2 ndc=uv*2.-1.;
 vec3 d=normalize(ahead+right*ndc.x*aspect*lens+up*ndc.y*lens);
 vec2 st=vec2(uv.x,1.-uv.y);
 float tag=materialAt(scene,st);
 vec3 c;
 bool solid=tag>.5;
 if(solid)c=texture(scene,st).rgb;
 else if(d.y<0.&&lake>.5)c=sea(uv,d,tag);
 else c=sky(d,1.,tag);
 if(tag==2.&&solid){
  // Foliage breaks into tufts of light and dark.
  float tuft=noise(uv*vec2(aspect,1.)*150.);
  c*=.42+.95*tuft*tuft+.25*tuft;
 }
 // Thin mist crawls over the water in front of everything that stands in it.
 vec2 loop=vec2(cos(angle),sin(angle));
 float low=exp(-pow((d.y+.055)*11.,2.));
 float wisp=smoothstep(.42,.86,fb(vec2(atan(d.x,-d.z)*4.2,d.y*17.)+loop*.32));
 c=mix(c,vec3(.24,.37,.46),low*wisp*clamp(fog*5.5+cloud*.12,0.,.6)*flies);
 c+=vec3(1.,.40,.082)*halos(d)*torch*(solid?.42:.66);
 if(flies>.5&&cloud<.6){
  // Fireflies.
  vec2 g=vec2(atan(d.x,-d.z)*17.,d.y*17.);vec2 id=floor(g);float s=h(id+5.);
  vec2 r=fract(g)-.5-.32*vec2(sin(angle*2.+s*TAU),cos(angle*3.+s*17.));
  float spark=(1.-smoothstep(.015,.075,length(r)))*step(.66,s)*(.5+.5*sin(angle*5.+s*40.))*(1.-smoothstep(.02,.22,d.y));
  c+=vec3(1.,.74,.27)*spark;
  if(spark>.2)tag=8.;
 }
 vec3 shoulder=max(c-.69,vec3(0.));
 c=min(c,vec3(.69))+.31*(1.-exp(-shoulder/.39));
 if(tag==4.)c.gb*=vec2(.86,.6);
 frag=vec4(clamp(c,0.,1.),tag/255.);
}
