// Instanced ruins, a clockwork instrument, a traveling lamp and a hooded figure.
// The returned scene graph is independent of the Studio UI and player.
function createObservatory(Engine) {
 const {shapeModel,mesh3D,heightField}=Engine;
    let seed = 87;
    function rand() {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    }
    const cube = shapeModel('cube'),
      rock = shapeModel('icosahedron'),
      nodes = [];
    function add(id, model, color, cells, opts = {}) {
      const obj = { id, model, style: { color, cells, variation: 0.85 }, ...opts };
      nodes.push(obj);
      return obj;
    }
    const stone = [0.34, 0.4, 0.42],
      brass = [0.94, 0.5, 0.12];
    const path = add('paving', cube, stone, [12, 9], { staticInstances: true, instances: [] });
    for (let i = -6; i <= 6; i++)
      for (let j = -9; j < 19; j++)
        path.instances.push({
          position: [1.21 * i, -0.12 + rand() * 0.035, 0.85 * j],
          scale: [0.596, 0.12, 0.417],
        });
    const pillars = add('ruins', cube, [0.38, 0.47, 0.54], [8, 6], { staticInstances: true, instances: [] });
    for (const x of [-4, 4])
      for (let z = -10; z < 11; z += 4.2) {
        const h = 5 + Math.floor(rand() * 7);
        for (let j = 0; j < h; j++)
          pillars.instances.push({
            position: [x, j * 0.59 + 0.295, z],
            scale: [0.5, 0.29, 0.5],
            rotation: [0, rand() * 0.09, 0],
          });
        for (const y of [0.23, h * 0.59])
          pillars.instances.push({ position: [x, y, z], scale: [0.76, 0.22, 0.76] });
      }
    const stairs = add('altar', cube, [0.52, 0.5, 0.45], [22, 3], { staticInstances: true, instances: [] });
    for (let i = 0; i < 4; i++)
      stairs.instances.push({
        position: [0, 0.12 + i * 0.24, 0],
        scale: [2.15 - i * 0.28, 0.12, 2.15 - i * 0.28],
      });
    const hills = heightField(160, 140, 60, 55, (x, z) => {
      const d = Math.min(1, Math.max(0, Math.abs(x) - 8, -z - 14) / 6);
      return -0.4 + d * (2.1 + 1.6 * Math.sin(x * .69) + Math.cos(z * 1.1) + rand() * 1.5);
    });
    add('crags', hills, [0.12, 0.22, 0.24], [5, 4], { castShadow: false });
    // One blade is one long sign, bent in three joints. Its stroke is the plant.
    const blade = mesh3D({
      positions: [0,.34,.68,1].flatMap(y => [-.19+.26*y*y, y, .10*y*y, .19+.26*y*y, y, .10*y*y]),
      uvs: [0,.34,.68,1].flatMap(y => [0,1-y,1,1-y]),
      indices: [0,1,2,2,1,3,2,3,4,4,3,5,4,5,6,6,5,7],
    });
    const grass = add(
      'reeds',
      blade,
      [0.063, 0.38, 0.17],
      [1, 1],
      { staticInstances: true, instances: [], wind: { amount: 0.32, speed: 2 }, castShadow: false },
    );
    for (let i = 0; i < 15000; i++)
      grass.instances.push({
        position: [(rand() > 0.5 ? 1 : -1) * (2.2 + rand() * 5), 0, rand() * 22 - 8],
        scale: [.25 + rand() * .22, .13 + rand() * rand() * .92, .5],
        rotation: [0, rand() * 6.28, 0],
      });
    const debris = add('rubble', rock, [0.24, 0.32, 0.28], [4, 3], { staticInstances: true, instances: [] });
    for (let i = 0; i < 210; i++)
      debris.instances.push({
        position: [(rand() < 0.5 ? -1 : 1) * (2.4 + rand() * 4), 0.02, rand() * 21 - 8],
        rotation: [rand(), rand(), rand()],
        scale: rand() * 0.29 + 0.05,
      });
    function ring(radius, tube) {
      const positions = [],
        indices = [],
        uvs = [],
        normals = [];
      for (let i = 0; i <= 120; i++)
        for (let j = 0; j <= 12; j++) {
          const a = (i * Math.PI) / 60,
            b = (j * Math.PI) / 6,
            x = Math.cos(a),
            y = Math.sin(a),
            s = Math.cos(b),
            z = Math.sin(b),
            r = radius + tube * s;
          positions.push(x * r, y * r, z * tube);
          normals.push(x * s, y * s, z);
          uvs.push(i / 120, j / 12);
          const k = i * 13 + j;
          if (i < 120 && j < 12) indices.push(k, k + 13, k + 1, k + 1, k + 13, k + 14);
        }
      return mesh3D({ positions, normals, indices, uvs });
    }
    const pivot = { id: 'axis', position: [0, 3.35, 0] };
    nodes.push(pivot);
    for (const [i, r] of [1.95, 1.66, 1.27].entries()) {
      const o = add('orbit' + i, ring(r, i === 0 ? 0.105 : 0.065), brass, [82, 5], { parent: 'axis' });
      Object.assign(o.style, {
        mapping: 'uv',
        metal: 0.64,
        roughness: 0.22,
        emissive: [0.28, 0.066, 0.009],
        charset: '+=XMVWX%#@',
      });
    }
    const ticks = add('ticks', cube, brass, [1, 1], {
      staticInstances: true,
      instances: [],
      parent: 'orbit0',
    });
    ticks.style.emissive = [0.55, 0.18, 0.01];
    for (let i = 0; i < 72; i++) {
      const a = (i * Math.PI) / 36;
      ticks.instances.push({
        position: [Math.cos(a) * 1.81, Math.sin(a) * 1.81, 0],
        rotation: [0, 0, a],
        scale: [i % 6 === 0 ? 0.21 : 0.07, 0.025, 0.048],
      });
    }
    const core = add('heart', rock, [1, 0.27, 0.03], [10, 12], {
      parent: 'axis',
      scale: [0.31, 0.59, 0.31],
      castShadow: false,
    });
    core.style.emissive = [3.6, 0.19, 0.034];
    const dust = add('dust', rock, brass, [1, 1], {
      staticInstances: true,
      instances: [],
      castShadow: false,
    });
    dust.style.emissive = [3, 1, 0.21];
    for (let i = 0; i < 330; i++)
      dust.instances.push({
        position: [rand() * 13 - 6.5, rand() * 7, rand() * 12 - 6],
        scale: 0.006 + rand() * .009,
      });
// Draped vines grow from the capitals. The geometry is instanced by shape.
const ivyMesh=mesh3D({
 positions:[-.42,.7,0,0,1.08,-.14,.42,.8,0,.03,0,.06,0,.6,.23],
 indices:[0,1,4,1,2,4,2,3,4,3,0,4],uvs:[0,0,.5,0,1,.1,.5,1,.5,.5]
});
const ivy=add('ivy',ivyMesh,[.059,.44,.199],[3,4],{
 staticInstances:true,instances:[],castShadow:false,wind:{amount:.118,speed:1.75,frequency:.95}
});
for(const stone of pillars.instances){
  if(stone.scale[1]>.24||stone.position[1]<2)continue;
  const [x,y,z]=stone.position;
  for(let k=0;k<8;k++){
    const angle=(k%4<2?0:-Math.sign(x)*1.57)+rand()*.45;
    const px=x+.77*Math.sin(angle)+(rand()-.5)*.81*Math.cos(angle);
    const pz=z+.77*Math.cos(angle)+(rand()-.5)*.81*Math.sin(angle);
    const n=4+Math.floor(rand()*21);
    for(let i=0;i<n;i++){
      const len=i/n;
      ivy.instances.push({
       position:[px+.11*Math.sin(i*.65)+.097*(i%2),y-i*.113,pz+.06*Math.cos(i*.5)],
       rotation:[-.24,angle+Math.sin(i)*.45,(i%2-.5)*1.1],
       scale:[.26-len*.14,.29-len*.11,.15]
      });
    }
  }
}
const flames=add('lanterns',rock,[.98,.49,.037],[2,3],{
 staticInstances:true,instances:[],castShadow:false
});
flames.style.emissive=[3.5,.27,.012];
const lamps=add('brackets',cube,[.075,.055,.019],[2,4],{staticInstances:true,instances:[]});
for(const side of [-1,1])for(const z of [-5.8,2.6,6.8,11]){
 const x=side*3.23;
 flames.instances.push({position:[x,1.64,z],scale:[.094,.176,.094]});
 lamps.instances.push({position:[x,1.36,z],scale:[.035,.166,.035]});
 for(const y of [1.49,1.83])lamps.instances.push({position:[x,y,z],scale:[.133,.033,.125]});
}
const actor=createTraveler(Engine);
nodes.push(...actor.nodes);
const base=new Map();
for(const node of nodes){
 const s=node.style;if(!s)continue;
 if(node===grass||node===ivy){
   s.charset=node===grass?"|/|!|l|/":".,/|tyiYVXW";s.emissive=[.0,.008,.002];s.mapping='uv';s.inkCutoff=node===grass?.38:.09;
 }else if(node===core||node===dust||node===flames)s.charset='xoaXz%#@';
 else if(node.id.startsWith('orbit'))s.charset='=+A8MX%#@';
 else if(!s.charset)s.charset='.:;=xzcaAH%M#@';
 if(!s.inkGain)s.inkGain=node===core||node===dust||node===flames?2.36:
    node.id.startsWith('orbit')||node===ticks?2.13:node===grass?.89:node===ivy?1.43:1.31;
 if(node.instances)s.instanceVariation=node===grass||node===ivy?.96:.61;
 // The material, for a picture that picks signs on the screen.
 s.surface={paving:1,ruins:1,altar:1,rubble:1,crags:1,reeds:2,ivy:2,ticks:7,heart:4,dust:8,lanterns:4,brackets:7}[node.id]??(node.id.startsWith('orbit')?7:/cape|cloak|hood/.test(node.id)?5:7);
 base.set(node,{...s});
}
const smoother=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)};
function frame(t,aspect,o={}){
 const ink=o.ink!==false;
 const scale=o.density??1, wind=o.wind??.56, power=o.power??1, drift=o.drift??1;
 const spin=t*drift;
 const walking=o.progress??t;
 // Smooth acceleration and braking with a constant stride during cruise.
 const ramp=1.35, run=7.6, end=run+ramp;
 const ease=x=>x*x*x*(1-x*.5);
 const d=walking<ramp?ramp*ease(Math.max(0,walking/ramp)):
   walking<run?walking-.5*ramp:
   walking<end?run-ramp*ease((end-walking)/ramp):run;
 const pace=smoother(walking/ramp)*smoother((end-walking)/ramp);
 const distance=d*.75;
 const position=o.player?.position??[-.92,.025,9.3-distance];
 const lamp=actor.pose({time:t,wind,position,yaw:o.player?.yaw??0,distance:o.player?.distance??distance,pace:o.player?.pace??pace});
 lamp.shadow=o.lamp!==false;
 lamp.color=lamp.color.map(c=>c*power);
 pivot.position[1]=3.35+.14*Math.sin(spin);
 nodes.find(n=>n.id==='orbit0').rotation=[0,.18*Math.sin(spin),spin*.09];
 nodes.find(n=>n.id==='orbit1').rotation=[.32,1+spin*.66,0];
 nodes.find(n=>n.id==='orbit2').rotation=[.68+spin*.54,0,spin*.32];
 core.rotation=[0,spin,0];
 dust.position=[0,.23*Math.sin(t),0];
 grass.wind.amount=.46*wind;ivy.wind.amount=.21*wind;
 for(const [n,b] of base){
   const s=n.style;
   s.strictGlyphs=ink;s.underpaint=ink?0:1;
   s.charset=o.charset||b.charset;
   s.glyphLock=o.lock??.86;
   s.variation=(o.variety??1)*(b.variation||.6);
   if(n!==grass)s.cells=[Math.max(.5,b.cells[0]*scale),Math.max(.5,b.cells[1]*scale*(o.spacing??1))];
   s.inkGain=b.inkGain;
   if(n===core||n.id.startsWith('orbit'))s.metal=o.metal??b.metal??0;
 }
 const yaw=o.yaw??0, tilt=o.tilt??0;
 const arc=.045*Math.sin(.28*t)-.042;
 const dist=(14.78-4.72*smoother(t/12))/(o.zoom||1);
 const camera=o.camera??{
  eye:[Math.sin(yaw+arc)*dist,Math.max(.38,1.89+tilt*4+.49*smoother(t/12)),Math.cos(yaw+arc)*dist],
  target:[0,2.45,0],
  near:.05,far:90,fov:Math.max(.869,Math.min(1.48,.78/aspect))
 };
 return {
   nodes,time:t,bloom:o.bloom??(ink?1.65:.4),bloomThreshold:ink?.052:.22,
   camera,ambient:[.073,.143,.216],
   sun:{direction:[Math.cos(.27*spin)-.45,1,-.72],color:[.45,.99,1.92],span:27,shadow:o.sun!==false},
   points:[
     lamp,
     {position:[1.25*Math.sin(spin),2.85,2.3*Math.cos(spin)],range:7.6,color:[14*power,3.8*power,.65*power]},
     ...[2.6,6.8,11].flatMap(z=>[-1,1].map(side=>({position:[side*3,1.66,z],range:3.64,color:[2.78*power,.52*power,.094*power]})))
   ],
   background:[.039,.094,.151],
   sky:{cells:[Math.round(1140*scale),Math.round(390*scale)],moonDirection:[.226,.315,-1],moonRadius:.082,clouds:.67,stars:1.24,wind:.18*wind},
   fog:o.fog??.042,exposure:o.exposure??1.98
 };
}
return {world:true,nodes,frame,actor};
}
