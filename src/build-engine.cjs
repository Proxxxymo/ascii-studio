// Everything here is bundled from the engine sources. No prebuilt file from
// E/dist or an earlier ascii-3d.js can leak into a release.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const out='../engine',base=path.resolve(__dirname,'../engine-src');
const esbuild=require(base+'/node_modules/esbuild');
const kernel=base+'/src/cinematic/';
const bundle=(entry,globalName)=>esbuild.buildSync({
  entryPoints:[entry],format:globalName?'iife':'esm',globalName,bundle:true,write:false,
  target:'es2020',platform:'browser',loader:{'.wasm':'binary'},external:['fs','path','crypto'],logLevel:'error',charset:'utf8',minify:true,legalComments:'inline'
}).outputFiles[0].text;

// Self-contained declarations, one build for each: together they would share a third file. tsup is slow here, so the result is cached by source hash.
function types(name){
  const files=dir=>fs.readdirSync(dir,{withFileTypes:true}).flatMap(f=>f.isDirectory()?files(dir+'/'+f.name):dir+'/'+f.name);
  const hash=crypto.createHash('sha1');
  for(const f of [__filename,base+'/src/scene3d.ts',base+'/src/decoders.ts',...files(base+'/src/scene3d'),...files(base+'/src/models')].sort())hash.update(fs.readFileSync(f));
  const cache=base+'/node_modules/.cache/kit-types',stamp=cache+'/stamp',key=hash.digest('hex');
  if(!fs.existsSync(stamp)||fs.readFileSync(stamp,'utf8')!==key){
    fs.mkdirSync(cache,{recursive:true});
    require('node:child_process').execFileSync(process.execPath,['-e',
      "(async()=>{for(const n of ['scene3d','decoders'])await require('tsup').build({entry:{[n]:'src/'+n+'.ts'},outDir:'node_modules/.cache/kit-types',clean:false,format:['esm'],dts:{only:true},config:false,silent:true})})().catch(e=>{console.error(e);process.exit(1)})"],
      {cwd:base,stdio:['ignore','ignore','inherit']});
    fs.writeFileSync(stamp,key);
  }
  return fs.readFileSync(cache+'/'+name+'.d.ts','utf8');
}

fs.mkdirSync(out,{recursive:true});
fs.writeFileSync('ascii-3d.js',bundle(base+'/src/scene3d.ts','Ascii3D'));
fs.writeFileSync(out+'/ascii-surface.js',bundle(kernel+'surface-api.js','AsciiSurface'));
fs.writeFileSync(out+'/ascii-surface.mjs',bundle(kernel+'surface-api.js'));
fs.copyFileSync(kernel+'surface-api.d.ts',out+'/ascii-surface.d.mts');
fs.writeFileSync(out+'/scene3d.mjs',bundle(base+'/src/scene3d.ts'));
fs.writeFileSync(out+'/scene3d.d.mts',types('scene3d'));
// Draco and KTX2 with their WebAssembly inside, for models that need them.
fs.writeFileSync('ascii-decoders.js',bundle(base+'/src/decoders.ts','AsciiDecoders'));
fs.writeFileSync(out+'/decoders.mjs',bundle(base+'/src/decoders.ts'));
fs.writeFileSync(out+'/decoders.d.mts',types('decoders'));
for(const f of ['ascii-3d.js','ascii-decoders.js','LICENSE','example.html','scene3d.html','traveler.js','observatory.js'])fs.copyFileSync(f,out+'/'+f);
// The guides live with the engine. In the kit the surface guide is called API.md.
for(const [from,to] of [['CINEMATIC.md','API.md'],['SCENE3D.md','SCENE3D.md']])fs.writeFileSync(out+'/'+to,fs.readFileSync(base+'/'+from,'utf8').replaceAll('CINEMATIC.md','API.md'));
module.exports=bundle(kernel+'studio.js','GlyphStudio')+'\nconst {asciiDevice,glyphAtlas,glyphSets,drawGlyph,make,makeSurface,makePrint}=GlyphStudio;\n';
