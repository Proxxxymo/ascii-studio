// node build-app.cjs — puts the built page into one Windows program. Uses the compiler of .NET Framework, a part of Windows.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{execFileSync}=require('node:child_process');
process.chdir(__dirname);
const csc=(process.env.windir||'C:/Windows')+'/Microsoft.NET/Framework64/v4.0.30319/csc.exe',out=path.resolve('../ASCII Studio.exe');
if(!fs.existsSync(csc)){console.log('ASCII Studio.exe is skipped: it can be built only on Windows');return}
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'ascii-'));
try{
 execFileSync(csc,['/nologo','/target:winexe','/platform:anycpu','/optimize+','/codepage:65001','/win32icon:app.ico','/r:System.Windows.Forms.dll','/r:System.Drawing.dll','/resource:app.ico,icon','/resource:'+path.resolve('../ASCII Studio.html')+',page','/out:'+tmp+'\\Studio.exe','studio-app.cs'],{stdio:'inherit'});
 // A running program cannot be overwritten, but it can be moved aside.
 try{fs.copyFileSync(tmp+'/Studio.exe',out)}catch(e){if(!['EBUSY','EPERM','EACCES'].includes(e.code))throw e;const old=path.resolve('../check/ASCII Studio '+Date.now()+'.old.exe');fs.renameSync(out,old);fs.copyFileSync(tmp+'/Studio.exe',out);console.log('The running program was moved to '+old)}
}finally{fs.rmSync(tmp,{recursive:true,force:true})}
