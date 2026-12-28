// node release.cjs — builds everything and writes three ZIPs and an unpacked app into ../release/.
// Files are taken by explicit lists. The result is scanned for private paths and stray media.
const fs=require('node:fs'),path=require('node:path'),{execSync,execFileSync}=require('node:child_process');
process.chdir(__dirname);
const E='../engine-src',R='../release',work=R+'/.work',APP='ASCII Studio 6',KIT='ASCII Studio Engine 6',SRC='ASCII Studio 6 sources';
execFileSync(process.execPath,['build.cjs'],{stdio:'inherit'});
execSync('npm run build',{cwd:E,stdio:'ignore'});
for(const d of [work,R+'/'+APP])fs.rmSync(d,{recursive:true,force:true});
fs.mkdirSync(work,{recursive:true});
const copy=(from,to)=>{fs.mkdirSync(path.dirname(to),{recursive:true});fs.copyFileSync(from,to)};
const licenses=dir=>{copy('LICENSE',dir+'/LICENSE.txt');for(const n of ['Mediabunny','ONNX','U2Net','YuNet','Draco','Basis'])copy('../LICENSE-'+n+'.txt',dir+'/LICENSE-'+n+'.txt')};
// 1. The application.
const app=R+'/'+APP;copy('../ASCII Studio.html',app+'/ASCII Studio.html');licenses(app);copy('../docs/MANUAL.ru.md',app+'/Инструкция.md');copy('../ASCII Studio.exe',app+'/ASCII Studio.exe');
fs.writeFileSync(app+'/Как запустить.txt','\ufeff'+fs.readFileSync('start.txt','utf8').replace(/\r?\n/g,'\r\n'));
// 2. The engine kit: works without npm, plus an npm package.
const kit=work+'/'+KIT;
for(const f of ['ascii-surface.js','ascii-surface.mjs','ascii-surface.d.mts','ascii-3d.js','scene3d.mjs','scene3d.d.mts','ascii-decoders.js','decoders.mjs','decoders.d.mts','example.html','scene3d.html','traveler.js','observatory.js','API.md','SCENE3D.md','LICENSE'])copy('../engine/'+f,kit+'/'+f);
copy('kit.md',kit+'/README.md');for(const n of ['Draco','Basis'])copy('../LICENSE-'+n+'.txt',kit+'/LICENSE-'+n+'.txt');
execSync('npm pack --ignore-scripts --pack-destination "'+path.resolve(kit)+'"',{cwd:E,stdio:'ignore'});
// 3. The project folder as it goes to git: sources of the application and of the engine.
const src=work+'/'+SRC,skip=new Set(['node_modules','dist','.git','photos.cjs']);
const tree=(from,to)=>{for(const f of fs.readdirSync(from,{withFileTypes:true}))if(!skip.has(f.name))f.isDirectory()?tree(from+'/'+f.name,to+'/'+f.name):copy(from+'/'+f.name,to+'/'+f.name)};
tree('.',src+'/src');tree(E,src+'/engine-src');tree('../docs',src+'/docs');
for(const f of ['README.md','.gitignore','.gitattributes','LICENSE',...fs.readdirSync('..').filter(f=>/^LICENSE-.*\.txt$/.test(f))])copy('../'+f,src+'/'+f);
// Nothing private may leave: the user name, home folders, control photos.
const names=[require('node:os').userInfo().username,...(fs.existsSync('photos.cjs')?Object.values(require('./photos.cjs')).map(f=>path.parse(f).name):[])],bad=[];
const scan=dir=>{for(const f of fs.readdirSync(dir,{withFileTypes:true})){const p=dir+'/'+f.name;if(f.isDirectory()){scan(p);continue}
 if(p.endsWith('.map'))continue;const b=fs.readFileSync(p);
 for(const x of names)if(f.name.includes(x)||b.includes(x))bad.push(p+' contains '+x)}};
scan(app);scan(work);scan(E+'/dist'); // the npm archive itself is compressed
if(bad.length)throw Error('Private data:\n'+bad.join('\n'));
const zip=(dir,name)=>{const out=path.resolve(R,name+'.zip');fs.rmSync(out,{force:true});
 execFileSync('python',['-c',"import sys,os,zipfile\nroot,out=sys.argv[1:]\nwith zipfile.ZipFile(out,'w',zipfile.ZIP_DEFLATED,compresslevel=6) as z:\n for d,_,fs in sorted(os.walk(root)):\n  for f in sorted(fs):\n   p=os.path.join(d,f);z.write(p,os.path.relpath(p,os.path.dirname(root)))",path.resolve(dir),out]);
 console.log(name+'.zip',(fs.statSync(out).size/1e6).toFixed(1)+' MB')};
zip(app,APP);zip(kit,KIT);zip(src,SRC);
fs.rmSync(work,{recursive:true,force:true});
