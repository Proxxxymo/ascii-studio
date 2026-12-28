// The look «Легенда» on scenes, a model, a photo and a video: large signs, real black between them, nothing but signs.
const {run,assert}=require('./studio-test.cjs'),path=require('path');
const obj='v -1 0 -1\nv 1 0 -1\nv 1 0 1\nv -1 0 1\nv 0 1.6 0\nf 1 2 3 4\nf 1 5 2\nf 2 5 3\nf 3 5 4\nf 4 5 1\n';
run(async(p,snap,load)=>{
 await p.evaluate(()=>{window.legendLook=()=>{
  pause();const read=()=>{const a=new Uint8Array(canvas.width*canvas.height*4);g.bindFramebuffer(g.FRAMEBUFFER,null);g.readPixels(0,0,canvas.width,canvas.height,g.RGBA,g.UNSIGNED_BYTE,a);return a};
  const share=(a,f)=>{let n=0;for(let i=0;i<a.length;i+=4)n+=f(Math.max(a[i],a[i+1],a[i+2]));return +(n/a.length*400).toFixed(1)};
  const click=n=>{[...$('looks').children].find(b=>b.textContent===n).click();draw();return gridSize[0]};
  const usual=click('Фактура'),columns=click('Легенда'),a=read(),relief=current.relief;
  const out={name:activeLook()?.name,finish:current.finish,usual,columns,dark:share(a,v=>v<24),light:share(a,v=>v>150)};
  current.relief=0;draw();const b=read();let d=0;for(let i=0;i<a.length;i+=4)d+=Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])>24;out.relief=+(d/a.length*400).toFixed(1);current.relief=relief;
  out.modes=[0,1,2,1].map(i=>{$('presets').children[i].click();return gridSize[0]});
  const v=checkStyle(JSON.parse(JSON.stringify(current)));out.saved=v.finish;
  letters.bind();g.texImage2D(g.TEXTURE_2D,0,g.RGBA,384,384,0,g.RGBA,g.UNSIGNED_BYTE,new Uint8Array(384*384*4));draw();out.empty=share(read(),v=>v>0);
  lastFont='';draw();out.back=share(read(),v=>v>24)>0;out.error=g.getError();return out}});
 const check=async(name,small)=>{const r=await p.evaluate(()=>legendLook());console.log(name,JSON.stringify(r));
  assert.equal(r.name,'Легенда');assert.equal(r.saved,4);assert(small||r.columns<r.usual,'signs must be larger');
  assert(r.dark>25,'no black between the signs');assert(r.relief>.5,'relief changes nothing');
  assert(r.modes[0]<r.modes[1]&&r.modes[1]<r.modes[2]&&r.modes[1]===r.modes[3],'sizes');assert.equal(r.empty,0,'something besides signs');assert(r.back);assert.equal(r.error,0)};
 for(const s of ['harbor','knot','astrolabe']){await p.selectOption('#scene',s);await p.waitForTimeout(300);await check(s)}
 await p.setInputFiles('#file',{name:'tent.obj',mimeType:'text/plain',buffer:Buffer.from(obj)});await p.waitForFunction(()=>custom?.file.name==='tent.obj'&&!loading&&!!model);await check('model');
 const png=await p.evaluate(()=>{const c=make(900,700),x=c.getContext('2d'),l=x.createLinearGradient(0,0,900,700);l.addColorStop(0,'#123');l.addColorStop(1,'#c85');x.fillStyle=l;x.fillRect(0,0,900,700);x.fillStyle='#eee';x.arc(450,350,160,0,7);x.fill();return c.toDataURL('image/png').split(',')[1]});
 await load({name:'ball.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});await check('photo',true);
 await load(path.join(__dirname,'test-clip.mp4'));await check('video',true);
 console.log('legend OK');
}).catch(e=>{console.error(String(e.message).slice(0,900));process.exitCode=1});
