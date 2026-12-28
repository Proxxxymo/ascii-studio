// An original seamless sixteen-beat cue for the lighthouse. Run with Node,
// then encode the stereo signed 16-bit 48 kHz PCM using FFmpeg.
const fs=require('node:fs');
const R=48000, D=15, N=R*D, beat=15/16, tau=2*Math.PI;
const l=new Float32Array(N),r=new Float32Array(N);
let seed=632245;
const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/2147483648)-1;
const hz=midi=>440*2**((midi-69)/12);
function note(start,midi,level,len,attack,decay,pan,overtones){
 const offset=Math.round(R*start*beat),frequency=hz(midi);
 for(const [ratio,gain,timeScale] of overtones){
   const f=tau*frequency*ratio/R,phase=rnd()*Math.PI,drift=rnd()*.23;
   let a=Math.sqrt(.5-.48*pan),b=Math.sqrt(.5+.48*pan);
   for(let i=0;i<len*R;i++){
     const t=i/R;
     const env=(1-Math.exp(-t/attack))*Math.exp(-t/(timeScale*decay))*Math.min(1,(len-t)*1.6);
     const wave=Math.sin(phase+f*i+drift*Math.sin(t*3.1));
     const k=(i+offset)%N,v=level*gain*env*wave;
     l[k]+=a*v;r[k]+=b*v;
   }
 }
}
const pad=[[1,1,1],[1.003,.46,.96],[2,.31,.89],[3.001,.10,.55],[4,.027,.61]];
const bells=[[1,1,1],[2.001,.37,.45],[3.006,.13,.29],[4.015,.037,.27],[5.41,.016,.17]];
const chords=[[38,45,53,60,64],[34,41,53,57,60],[29,41,48,57,67],[36,43,52,55,62]];
chords.forEach((ch,j)=>{
 ch.forEach((n,i)=>note(4*j+i*.054,n,[.26,.105,.087,.083,.061][i],7.2,.69+i*.09,3.8,[0,-.17,.45,-.5,.32][i],pad));
});
for(const [start,n,v] of [[.06,69,.82],[1.5,72,.5],[2,76,.53],[4.05,77,.7],[5.5,72,.45],[6.5,69,.32],[7,65,.4],[8.04,67,.85],[9,72,.47],[10.5,76,.46],[11,77,.56],[12.10,74,.88],[13.5,67,.37],[14,64,.28]]){
 note(start,n,v*.135,5,.008,1.26,rnd()*.54,bells);
 if(v>.5)note(start+.025,n-12,v*.092,4.2,.046,1.19,rnd()*.34,bells);
}
// Periodic convolution, so tails cross the loop point.
for(const [delay,gain] of [[.121,.105],[.244,.086],[.338,.076],[.702,.105],[1.412,.073],[2.1,.041]]){
 const sl=l.slice(),sr=r.slice(),shift=Math.round(R*delay);
 for(let i=0;i<N;i++){const j=(i+N-shift)%N;l[i]+=gain*sr[j];r[i]+=gain*sl[j]}
}
for(const [track,offset] of [[l,0],[r,.27]]){
 let lo=0,hi=0,swell=0;
 for(let i=0;i<N;i++){
   const t=i/R,noise=rnd();
   lo+=(noise-lo)*.125;hi+=(noise-hi)*.009;swell+=(hi-swell)*.0007;
   const surf=.47+.31*Math.cos(tau*t*3/D+offset)+.22*Math.cos(tau*t*5/D+.7*offset);
   track[i]+=(.031*(lo-hi)+.148*(hi-swell))*(.4+surf)*Math.min(1,i/2300,(N-i)/2300);
 }
}
let peak=0;
for(let i=0;i<N;i++)peak=Math.max(peak,Math.abs(l[i]),Math.abs(r[i]));
const pcm=Buffer.alloc(N*4);
for(let i=0;i<N;i++){pcm.writeInt16LE(Math.round(l[i]*26000/peak),4*i);pcm.writeInt16LE(Math.round(r[i]*26000/peak),4*i+2)}
fs.writeFileSync('../beacon.pcm',pcm)
