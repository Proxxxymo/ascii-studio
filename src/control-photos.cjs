// Photos for the checks of faces, tone and masks. They are personal, so the repository has none:
// copy photos.example.cjs to photos.cjs and name your own files. Without them these checks are skipped.
const fs=require('node:fs');
let photos={};try{photos=require('./photos.cjs')}catch{}
for(const name of ['dog','wood','portrait'])if(!photos[name]||!fs.existsSync(photos[name])){console.log('skipped: no photo «'+name+'», see photos.example.cjs');process.exit(0)}
module.exports=Object.fromEntries(Object.entries(photos).map(([k,v])=>[k,v.replaceAll('\\','/')]));
