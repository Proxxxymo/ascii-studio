// Import of GLB and OBJ (with MTL) through the Studio file input.
const fs=require('node:fs');
const {run,assert}=require('./studio-test.cjs');
function glb(){
 // A colored pyramid with UVs, one node, one material.
 const P=[-1,0,-1, 1,0,-1, 1,0,1, -1,0,1, 0,1.6,0],I=[0,1,2,0,2,3,0,4,1,1,4,2,2,4,3,3,4,0],U=[0,0,1,0,1,1,0,1,.5,.5];
 const bin=Buffer.concat([Buffer.from(new Float32Array(P).buffer),Buffer.from(new Float32Array(U).buffer),Buffer.from(new Uint16Array(I).buffer)]);
 const json={asset:{version:'2.0'},scene:0,scenes:[{nodes:[0]}],nodes:[{mesh:0}],
  meshes:[{primitives:[{attributes:{POSITION:0,TEXCOORD_0:1},indices:2,material:0}]}],materials:[{pbrMetallicRoughness:{baseColorFactor:[1,.45,.1,1]}}],
  accessors:[{bufferView:0,componentType:5126,count:5,type:'VEC3',min:[-1,0,-1],max:[1,1.6,1]},{bufferView:1,componentType:5126,count:5,type:'VEC2'},{bufferView:2,componentType:5123,count:18,type:'SCALAR'}],
  bufferViews:[{buffer:0,byteOffset:0,byteLength:60},{buffer:0,byteOffset:60,byteLength:40},{buffer:0,byteOffset:100,byteLength:36}],buffers:[{byteLength:bin.length}]};
 return pack(json,bin);
}
function pack(json,bin){
 let j=Buffer.from(JSON.stringify(json));j=Buffer.concat([j,Buffer.alloc((4-j.length%4)%4,32)]);
 const head=(n,t)=>{const h=Buffer.alloc(8);h.writeUInt32LE(n,0);h.write(t,4,'latin1');return h};
 const body=Buffer.concat([head(j.length,'JSON'),j,head(bin.length,'BIN\0'),bin]),top=Buffer.alloc(12);
 top.write('glTF',0,'latin1');top.writeUInt32LE(2,4);top.writeUInt32LE(12+body.length,8);return Buffer.concat([top,body]);
}
// A bent square packed with Draco, with a KTX2 texture (red on the left, blue on the right) and a shape that lifts it.
function packed(){
 const draco=Buffer.from('RFJBQ08CAgEBAAAACQgBCAIAA3/aB/8BEf8CiEAC/wAAAAAAAQAJAwAAAgEDCQIAAQIBAQEADAORIx0HH1UVBASOPYT//////w+A/wPg/wAACAAAAAAA/wcAAAAAAAAAAAAAAAAAAAAAAEALAQEBAAsDrSofVRUDKmJM////PwAA/A8AAAAAAP8DAAAAAAAAAAAAAAAAgD8K','base64'),ktx=Buffer.from('q0tUWCAyMLsNChoKAAAAAAEAAAAIAAAACAAAAAAAAAAAAAAAAQAAAAEAAAACAAAAaAAAACwAAACUAAAAJAAAAAAAAAAAAAAAAAAAAAAAAAC4AAAAAAAAACQAAAAAAAAAQAAAAAAAAAAsAAAAAAAAAAIAKACmAQIAAwMAABAAAAAAAAAAAAB/AAAAAAAAAAAA/////x8AAABLVFh3cml0ZXIAQmFzaXMgVW5pdmVyc2FsIDIuNTAAACi1L/0gQN0AAIDXHIXiP+JlAJeCh/u/MMsDAwBDYTDz8RdwAQ==','base64');
 const lift=Buffer.from(new Float32Array(27).map((_,i)=>i%3===1?2:0).buffer),two=Buffer.from(new Float32Array([0,1]).buffer);
 const parts=[draco,ktx,lift,two],views=[];let at=0;
 const bin=Buffer.concat(parts.map(b=>{views.push({buffer:0,byteOffset:at,byteLength:b.length});b=Buffer.concat([b,Buffer.alloc((4-b.length%4)%4)]);at+=b.length;return b}));
 return pack({asset:{version:'2.0'},extensionsRequired:['KHR_draco_mesh_compression','KHR_texture_basisu'],scenes:[{nodes:[0]}],nodes:[{mesh:0}],
  meshes:[{primitives:[{attributes:{POSITION:0,TEXCOORD_0:1},indices:2,material:0,targets:[{POSITION:3}],extensions:{KHR_draco_mesh_compression:{bufferView:0,attributes:{POSITION:0,TEXCOORD_0:1}}}}]}],
  materials:[{doubleSided:true,pbrMetallicRoughness:{baseColorTexture:{index:0}}}],textures:[{extensions:{KHR_texture_basisu:{source:0}}}],images:[{bufferView:1,mimeType:'image/ktx2'}],
  accessors:[{count:9,type:'VEC3',componentType:5126},{count:9,type:'VEC2',componentType:5126},{count:24,type:'SCALAR',componentType:5123},{bufferView:2,count:9,type:'VEC3',componentType:5126},{bufferView:3,count:2,type:'SCALAR',componentType:5126}],
  animations:[{name:'lift',channels:[{sampler:0,target:{node:0,path:'weights'}}],samplers:[{input:4,output:4}]}],bufferViews:views,buffers:[{byteLength:bin.length}]},bin);
}
// A ribbon hanging on a chain of 60 bones (more than the old limit of 48), with two clips.
function ribbon(){
 const N=60,h=.06,P=[],J=[],W=[],I=[],B=[],q=a=>[0,0,Math.sin(a/2),Math.cos(a/2)];
 for(let i=0;i<=N;i++)for(const x of [-.4,.4]){P.push(x,i*h,0);J.push(Math.min(i,N-1),0,0,0);W.push(1,0,0,0)}
 for(let i=0;i<N;i++){const a=i*2;I.push(a,a+1,a+2,a+1,a+3,a+2);B.push(1,0,0,0, 0,1,0,0, 0,0,1,0, 0,-i*h,0,1)}
 const parts=[],views=[],acc=[];let at=0;
 const add=(arr,type,componentType,count,extra)=>{let b=Buffer.from(arr.buffer);views.push({buffer:0,byteOffset:at,byteLength:b.length});b=Buffer.concat([b,Buffer.alloc((4-b.length%4)%4)]);parts.push(b);at+=b.length;return acc.push({bufferView:views.length-1,componentType,count,type,...extra})-1};
 const n=P.length/3,p=add(new Float32Array(P),'VEC3',5126,n,{min:[-.4,0,0],max:[.4,N*h,0]}),j=add(new Uint8Array(J),'VEC4',5121,n),w=add(new Float32Array(W),'VEC4',5126,n),
  ix=add(new Uint16Array(I),'SCALAR',5123,I.length),ib=add(new Float32Array(B),'MAT4',5126,N),time=add(new Float32Array([0,1,2]),'SCALAR',5126,3,{min:[0],max:[2]}),
  left=add(new Float32Array([...q(0),...q(.04),...q(0)]),'VEC4',5126,3),right=add(new Float32Array([...q(0),...q(-.04),...q(0)]),'VEC4',5126,3);
 const clip=(name,output)=>({name,samplers:[{input:time,output}],channels:Array.from({length:N},(_,node)=>({sampler:0,target:{node,path:'rotation'}}))});
 return pack({asset:{version:'2.0'},scene:0,scenes:[{nodes:[0,N]}],
  nodes:[...Array.from({length:N},(_,i)=>({translation:[0,i?h:0,0],...(i<N-1?{children:[i+1]}:{})})),{mesh:0,skin:0}],
  meshes:[{primitives:[{attributes:{POSITION:p,JOINTS_0:j,WEIGHTS_0:w},indices:ix,material:0}]}],materials:[{doubleSided:true,pbrMetallicRoughness:{baseColorFactor:[.3,.8,1,1]}}],
  skins:[{joints:Array.from({length:N},(_,i)=>i),inverseBindMatrices:ib}],animations:[clip('left',left),clip('right',right)],accessors:acc,bufferViews:views,buffers:[{byteLength:at}]},Buffer.concat(parts));
}
const obj='mtllib box.mtl\nv -1 0 -1\nv 1 0 -1\nv 1 0 1\nv -1 0 1\nv 0 1.6 0\nusemtl red\nf 1 2 3 4\nf 1 5 2\nf 2 5 3\nusemtl blue\nf 3 5 4\nf 4 5 1\n';
const mtl='newmtl red\nKd 0.9 0.1 0.05\nnewmtl blue\nKd 0.1 0.3 0.95\n';
run(async(p,snap)=>{
 const files={glb:[{name:'pyramid.glb',mimeType:'model/gltf-binary',buffer:glb()}],
  obj:[{name:'box.mtl',mimeType:'text/plain',buffer:Buffer.from(mtl)},{name:'box.obj',mimeType:'text/plain',buffer:Buffer.from(obj)}]};
 for(const [id,list] of Object.entries(files)){
  await p.setInputFiles('#file',list);await p.waitForFunction(n=>custom?.file.name===n&&!loading&&!!model,list.at(-1).name,{timeout:8000});
  const r=await p.evaluate(()=>{
   const out=[];
   for(const projection of model.uvs?[0,1,2,3]:[0,1,3]){
    current.projection=projection;current.finish=1;sync();draw();
    const a=new Uint8Array(canvas.width*canvas.height*4);g.readPixels(0,0,canvas.width,canvas.height,g.RGBA,g.UNSIGNED_BYTE,a);
    let lit=0;for(let i=0;i<a.length;i+=4)lit+=a[i]+a[i+1]+a[i+2]>60;out.push([projection,gridSize,Math.round(lit/a.length*4000)/10]);
   }
   rot.x=.8;draw();return [out,model.materials.length,g.getError(),engine.gl.getError()]});
  console.log(id,JSON.stringify(r));assert(r[0].every(x=>x[2]>1),'nothing drawn');assert.deepEqual(r.slice(2),[0,0]);
  await snap('model-'+id,900);
 }
 assert(await p.evaluate(()=>$('clipRow').hidden),'a still model has no clip list');
 await p.setInputFiles('#file',{name:'ribbon.glb',mimeType:'model/gltf-binary',buffer:ribbon()});
 await p.waitForFunction(()=>custom?.file.name==='ribbon.glb'&&!loading&&!!model?.rig);
 const r=await p.evaluate(()=>{
  const pic=t=>{sceneFrame(t,model,rot);const G=engine.gl,w=G.drawingBufferWidth,h=G.drawingBufferHeight,a=new Uint8Array(w*h*4);G.readPixels(0,0,w,h,G.RGBA,G.UNSIGNED_BYTE,a);
   let n=0,x=0;for(let i=0;i<a.length;i+=4)if(a[i+2]>70){n++;x+=(i/4)%w}return {n,x:x/n/w,sum:a.reduce((s,v,i)=>(s*31+v)|0,0)}};
  const names=[...$('clip').options].map(o=>o.text),still=pic(0),left=pic(1),again=pic(3);
  $('clip').value='1';$('clip').onchange();const right=pic(1);return {names,shown:!$('clipRow').hidden,still,left,again,right,err:engine.gl.getError()}});
 console.log('clips',JSON.stringify(r));
 assert(r.shown&&r.names.length===2);assert.equal(r.err,0);assert.equal(r.left.sum,r.again.sum,'a loop repeats exactly');
 assert(r.still.n>500&&Math.abs(r.left.x-r.right.x)>.05,'the two clips must bend to different sides');
 await snap('model-clip',900);
 await p.setInputFiles('#file',{name:'packed.glb',mimeType:'model/gltf-binary',buffer:packed()});
 await p.waitForFunction(()=>custom?.file.name==='packed.glb'&&!loading&&!!model?.rig);
 const q=await p.evaluate(()=>{
  const pic=t=>{sceneFrame(t,model,{x:0,y:0,zoom:1});const G=engine.gl,w=G.drawingBufferWidth,h=G.drawingBufferHeight,a=new Uint8Array(w*h*4);G.readPixels(0,0,w,h,G.RGBA,G.UNSIGNED_BYTE,a);
   let red=[0,0],blue=[0,0],y=0;for(let i=0;i<a.length;i+=4){const x=(i/4)%w,r=a[i],b=a[i+2];if(r>60&&r>b*1.5){red[0]++;red[1]+=x/w;y+=((i/4/w)|0)/h}if(b>60&&b>r*1.5){blue[0]++;blue[1]+=x/w}}return {n:red[0],red:red[1]/red[0],blue:blue[1]/blue[0],y:y/red[0]}};
  return {down:pic(0),up:pic(.9),err:engine.gl.getError()}});
 console.log('packed',JSON.stringify(q));
 assert(q.err===0&&q.down.n>300&&q.down.red<q.down.blue,'the KTX2 texture must lie on the Draco mesh');assert(q.up.y>q.down.y+.1,'the shape must lift the square');
 await p.setInputFiles('#file',{name:'broken.glb',mimeType:'model/gltf-binary',buffer:Buffer.from('glTFxxxx')});
 await p.waitForFunction(()=>!loading&&$('notice').textContent.startsWith('Ошибка'));
 assert.equal(await p.evaluate(()=>custom.file.name),'packed.glb','a broken file must not replace the open model');
 console.log('models OK');
}).catch(e=>{console.error(String(e.message).slice(0,600));process.exitCode=1});
