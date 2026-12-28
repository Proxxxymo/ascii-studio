// A reusable articulated traveler. World units are meters. Local forward is -Z.
// Render any pose without stepping a simulation, including random video seeks.
function createTraveler(Engine, prefix='traveler') {
 const {mesh3D,transform3D}=Engine;
 const nodes=[{id:prefix}];
 const tau=Math.PI*2;
 function revolve(profile,segments=16){
   const positions=[],indices=[],uvs=[];
   for(let j=0;j<profile.length;j++){
     const [y,rx,rz,z=0]=profile[j];
     for(let i=0;i<=segments;i++){
       const a=i/segments*tau,k=j*(segments+1)+i;
       positions.push(rx*Math.sin(a),y,z+rz*Math.cos(a));
       uvs.push(i/segments,1-j/(profile.length-1));
       if(i<segments&&j<profile.length-1)indices.push(k,k+1,k+segments+1,k+1,k+segments+2,k+segments+1);
     }
   }
   return mesh3D({positions,indices,uvs})
 }
 const ball=revolve(Array.from({length:13},(_,i)=>{
   const a=i*Math.PI/12;return [-Math.cos(a),Math.max(.001,Math.sin(a)),Math.max(.001,Math.sin(a))]
 }));
 const shaft=revolve([[-1,.68,.68],[-.9,.94,.94],[.52,1,1],[.96,.79,.79],[1,.01,.01]],12);
 const coal=[.026,.041,.065],leather=[.12,.053,.031],red=[.63,.036,.014],gold=[.92,.49,.084];
 function piece(name,model,color,cells,opts={},other={}){
   const node={id:prefix+'-'+name,parent:prefix,model,style:{
    strictGlyphs:true,underpaint:0,glyphLock:.89,inkGain:1.55,variation:.58,
    charset:'.,:!iszxcyTXMH%#@',cells,mapping:'uv',color,...opts},...other};
   nodes.push(node);return node
 }
 const body=piece('tunic',revolve([[.68,.22,.174],[.75,.22,.15],[1.08,.154,.126],[1.37,.223,.149],[1.48,.21,.128],[1.54,.097,.083]]),coal,[29,16]);
 const hood=piece('hood',revolve([[1.43,.205,.15,.043],[1.49,.18,.17,.025],[1.60,.15,.19],[1.72,.143,.15,-.011],[1.80,.1,.116,-.02],[1.844,.025,.048]]),red,[22,10],{emissive:[.147,.004,.002]});
 const face=piece('visor',ball,coal,[14,8],{metal:.27},{scale:[.105,.136,.084]});
 const belt=piece('sash',ball,gold,[26,4],{metal:.65},{scale:[.187,.042,.149]});
 const collar=piece('collar',ball,[.76,.04,.019],[35,5],{emissive:[.24,.006,.003]},{scale:[.259,.09,.19]});
 const lamp=piece('globe',ball,[1,.43,.09],[8,5],{emissive:[3.8,.91,.133],charset:'XY8#@',inkGain:2.55},{scale:[.08,.119,.08],castShadow:false});
 const cap=piece('cap',ball,gold,[10,3],{metal:.82},{scale:[.095,.035,.095],castShadow:false});
 const handle=piece('handle',shaft,leather,[5,6],{},{scale:[.012,.063,.012],castShadow:false});
 const legs=[],arms=[];
 for(const sign of [-1,1]){
   legs.push({sign,thigh:piece('thigh'+sign,shaft,coal,[13,9]),shin:piece('calf'+sign,shaft,leather,[13,9]),shoe:piece('shoe'+sign,ball,leather,[10,4],{},{scale:[.086,.072,.155]})});
   arms.push({sign,sleeve:piece('sleeve'+sign,shaft,red,[16,8],{emissive:[.059,.001,0]}),wrist:piece('sleeveEnd'+sign,shaft,coal,[11,6]),hand:piece('glove'+sign,ball,leather,[7,4],{},{scale:[.061,.076,.064]})});
 }
 // The cape is a single pleated cloth mesh. Four rows of bones across its
 // width and six down its length drive both the shadow and visible passes.
 const positions=[],uvs=[],colors=[],indices=[],weights=[],joints=[];
 const nx=36,ny=27,bx=3,by=5;
 for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){
   const u=i/nx,v=j/ny,x=u*2-1;
   const folds=.024*Math.sin(16*x+v*1.1)+.019*Math.cos(8*x);
   const taper=.213+.20*v+.042*Math.sin(v*Math.PI);
   positions.push(x*taper,1.51-v*(1.025+.055*Math.sin(x*5)+.12*(1-x*x)),
     .17+v*.266+folds-(.115+.07*v)*x*x);
   uvs.push(u,v);
   const piping=i===1||i===nx-1||j===ny-1;
   const motif=Math.abs(Math.abs(u-.5)*1.5+Math.abs(v-.34)-.15)<.028;
   const value=.73+.24*Math.cos(15*x+1.1)+.075*v;
   colors.push(...(piping||motif?[1.0,.41,.054]:[value,.024*value,.018*value]));
   const h=Math.min(bx-1,Math.floor(u*bx)),k=Math.min(by-1,Math.floor(v*by));
   const a=u*bx-h,b=v*by-k,n=k*(bx+1)+h;
   joints.push(n,n+1,n+bx+1,n+bx+2);weights.push((1-a)*(1-b),a*(1-b),(1-a)*b,a*b);
   if(i<nx&&j<ny){const p=j*(nx+1)+i;indices.push(p,p+1,p+nx+1,p+1,p+nx+2,p+nx+1)}
 }
 const palette=Array.from({length:(bx+1)*(by+1)},()=>transform3D());
 const cape=piece('cape',mesh3D({positions,indices,uvs,colors,preserveVertices:true}),[1,1,1],[32,25],{
   emissive:[.162,.002,.001],charset:'.:/iyvtsTzZXkMH@',inkGain:1.69
 },{skin:{joints:new Uint16Array(joints),weights:new Float32Array(weights),palette}});
 function span(node,p,q,r){
   const x=q[0]-p[0],y=q[1]-p[1],z=q[2]-p[2],d=Math.hypot(x,y,z);
   node.position=p.map((v,i)=>(v+q[i])*.5);
   node.rotation=[Math.asin(z/d),0,Math.atan2(-x,y)];
   node.scale=[r,(d+.052)*.5,r];
 }
 const stride=1.18;
 function pose({position=[0,0,0],yaw=0,distance=0,pace=0,time=0,wind=.55}={}){
   const cycle=distance/stride,phase=cycle*tau,swing=Math.sin(phase),p=Math.max(0,Math.min(1,pace));
   const raise=.017*p*Math.cos(phase*2)+.008*Math.sin(time*2.15);
   const hip=.895+raise,side=.038*p*swing;
   nodes[0].position=position;nodes[0].rotation=[0,yaw,0];
   for(const {sign,thigh,shin,shoe} of legs){
     // The stance foot cancels the exact travel of the root. During swing it
     // covers one stride with zero world speed at both contacts.
     const f=((cycle+(sign>0?.5:0))%1+1)%1;
     const walking=f>.5,lambda=2*f-1;
     const u=walking?lambda*lambda*(3-2*lambda):0;
     const z=p*stride*(f-.25-u)+sign*(1-p)*.08;
     const lift=walking?Math.sin(lambda*Math.PI)**2*.146*p:0;
     const X=sign*.113,ankle=.096+lift,dY=hip-ankle;
     const dist=Math.hypot(dY,z),knee=Math.sqrt(Math.max(.001,.439**2-dist*dist*.25));
     const pivot=[X+side*.4,(ankle+hip)*.5-z/dist*knee,z*.5-dY/dist*knee];
     span(thigh,[X+side,hip,0],pivot,.103);
     span(shin,pivot,[X,ankle,z],.081);
     shoe.position=[X,.072+lift,z-.056];
     shoe.rotation=[walking?-.29*Math.sin(2*Math.PI*lambda)*p:0,sign*-.09,0];
   }
   const turn=.122*p*Math.cos(phase);
   for(const node of [body,belt,collar,hood,face]){
     node.position=[side*.7,raise,0];node.rotation=[-.026*p,turn,side*.33];
   }
   collar.position=[side*.7,1.48+raise,.004];belt.position=[side,.99+raise,0];
   hood.rotation=[-.013*p,.5*turn,0];
   face.position=[side*.7,1.632+raise,-.125];
   for(const {sign,sleeve,wrist,hand} of arms){
     const torch=sign>0,arm=sign*Math.cos(phase)*p;
     const elbow=[sign*.296+side*.68,1.155+raise,.052-arm*.113];
     const palm=[sign*(torch?.419:.308)+side*.74,(torch?1.073:.908)+raise+arm*.032,(torch?-.202:-.107)-arm*(torch?.07:.186)];
     span(sleeve,[sign*.198+side*.7,1.41+raise,-sign*turn*.19],elbow,.092);
     span(wrist,elbow,palm,.073);
     hand.position=palm;
     if(torch){
       lamp.position=[palm[0]+.021,palm[1]-.248,palm[2]+.057*p*swing];
       cap.position=[lamp.position[0],lamp.position[1]+.118,lamp.position[2]];
       handle.position=[lamp.position[0],palm[1]-.067,lamp.position[2]];
     }
   }
   cape.position=[side*.7,raise,0];cape.rotation=[0,turn,0];
   for(let j=0;j<=by;j++)for(let i=0;i<=bx;i++){
     const y=j/by,x=i/bx*2-1,k=j*(bx+1)+i;
     const pulse=Math.sin(3.21*time-4.1*y+2.7*x),w=y*y;
     const curl=wind*(.044*pulse+.12*Math.sin(time*1.28-y*1.3));
     const m=palette[k];
     m[12]=w*(curl-.205*wind-p*.086*Math.sin(phase-y));
     m[13]=w*(.056*wind*pulse+.09*p);
     m[14]=w*(p*(.17+.083*Math.cos(phase-y))+.093*wind*Math.sin(3*time-y*2+x*4));
   }
   const [x,y,z]=lamp.position;
   const lampWorld=[position[0]+x*Math.cos(yaw)+z*Math.sin(yaw),position[1]+y,position[2]-x*Math.sin(yaw)+z*Math.cos(yaw)];
   return {position:lampWorld,range:4.7,color:[6.5+.25*Math.sin(time*8),1.52,.23],shadow:true,bias:.007};
 }
 return {nodes,pose,stride};
}
