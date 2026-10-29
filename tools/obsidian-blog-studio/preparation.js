"use strict";
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),crypto=require('node:crypto');
const STEPS={translate:{label:'自动翻译',file:'tools/translate.mjs',args:[]},font:{label:'字体更新',file:'tools/versefont.mjs',args:[]},images:{label:'图片压缩',file:'tools/images.mjs',args:['--write']}};
function redact(value){return String(value).replace(/\b(?:sk-[a-zA-Z0-9_-]{12,}|gh[pousr]_[a-zA-Z0-9_]{20,})\b/g,'[已隐藏凭据]').replace(/(Bearer\s+)\S+/gi,'$1[已隐藏]').replace(/((?:api[_-]?key|password|secret|access[_-]?token)\s*[:=]\s*)[^\s,;]+/gi,'$1[已隐藏]');}
class Preparation {
 constructor(backend,{environment,timeouts={},heartbeatMs=15000,killGraceMs=2000}={}){this.backend=backend;this.root=backend.context.hexoRoot;this.environment=environment;this.timeouts={translate:1800000,font:180000,images:600000,...timeouts};this.heartbeatMs=heartbeatMs;this.killGraceMs=killGraceMs;this.status={state:'idle',step:null,index:0,total:0};this.child=null;this.busy=false;this.disposed=false;}
 available(){return Object.fromEntries(Object.entries(STEPS).map(([key,step])=>[key,fs.existsSync(path.join(this.root,step.file))]));}
 update(patch){Object.assign(this.status,patch);this.backend.onChange();}
 log(text){this.backend.log('[上线准备] '+redact(text));}
 async env(){if(this.environment)return {...this.environment,PATH:path.dirname(this.backend.node.path)+path.delimiter+(this.environment.PATH||process.env.PATH||'')};let search=process.env.PATH||'';if(process.platform!=='win32'){try{const shell=process.platform==='darwin'?'/bin/zsh':'/bin/sh',args=[process.platform==='darwin'?'-lic':'-lc','printf "%s" "$PATH"'];search=await new Promise((resolve,reject)=>cp.execFile(shell,args,{cwd:this.root,encoding:'utf8',timeout:8000},(e,out)=>e?reject(e):resolve(out.trim().split(/\r?\n/).at(-1))));}catch{}}
  return {...process.env,PATH:path.dirname(this.backend.node.path)+path.delimiter+search};}
 checkCancelled(){if(this.cancelled||this.disposed)throw Error('上线准备已停止。');}
 async run(kind){if(this.disposed)throw Error('工作台已卸载。');if(this.busy)throw Error('已有上线准备任务正在运行。');const keys=kind==='all'?Object.keys(STEPS):[kind];if(keys.some(k=>!Object.hasOwn(STEPS,k)))throw Error('未知上线准备任务。');const missing=keys.filter(k=>!this.available()[k]);if(missing.length)throw Error('项目缺少脚本：'+missing.map(k=>STEPS[k].file).join('、'));
  this.busy=true;this.cancelled=false;this.update({state:'running',step:keys[0],index:0,total:keys.length,backup:null,error:null});this.log('开始'+(kind==='all'?'一键准备':STEPS[kind].label));
  try{if(!this.backend.node)await this.backend.initialize();this.checkCancelled();const env=await this.env();this.checkCancelled();for(const [i,key] of keys.entries()){this.checkCancelled();this.update({step:key,index:i+1,stepStartedAt:Date.now()});this.log((i+1)+'/'+keys.length+' '+STEPS[key].label);
    if(key==='images'){const backup=await this.backupImages();this.update({backup});if(backup)this.log('原图备份：'+backup);}
    this.checkCancelled();await this.execute(STEPS[key].file,STEPS[key].args,env);this.checkCancelled();
    if(key==='images'&&fs.existsSync(path.join(this.root,'tools/thumbs.mjs'))){this.log('更新相册缩略图');await this.execute('tools/thumbs.mjs',[],env);this.checkCancelled();}
   }
   this.update({state:'done'});this.log('全部所选步骤已完成。');return this.status;
  }catch(error){const stopped=this.cancelled||this.disposed;this.update({state:stopped?'cancelled':'error',error:stopped?'已停止':redact(error.message)});this.log(stopped?'已停止，不再执行后续步骤。':redact(error.message)+'；后续步骤未执行。');throw error;
  }finally{this.busy=false;this.child=null;this.backend.onChange();}}
 terminate(child){if(!child)return;const signal=value=>{try{if(process.platform!=='win32')process.kill(-child.pid,value);else child.kill(value);}catch{try{child.kill(value);}catch{}}};signal('SIGTERM');clearTimeout(this.killTimer);this.killTimer=setTimeout(()=>{if(this.child===child)signal('SIGKILL');},this.killGraceMs);}
 execute(relative,args,env){return new Promise((resolve,reject)=>{
  let child;try{child=cp.spawn(this.backend.node.path,[path.join(this.root,relative),...args],{cwd:this.root,env,stdio:['ignore','pipe','pipe'],windowsHide:true,detached:process.platform!=='win32'});}catch(e){reject(e);return;}this.child=child;
  let timedOut=false,settled=false;const start=Date.now(),limit=this.timeouts[this.status.step],label=STEPS[this.status.step]?.label||'任务';
  const timeout=setTimeout(()=>{timedOut=true;this.log(label+'超过 '+Math.round(limit/1000)+' 秒，正在停止进程。');this.terminate(child);},limit);
  const heartbeat=setInterval(()=>this.log(label+'仍在运行，已等待 '+Math.floor((Date.now()-start)/1000)+' 秒。'),this.heartbeatMs);
  const output=()=>{let pending='';return {write:chunk=>{pending+=chunk;const lines=pending.split(/\r?\n/);pending=lines.pop();for(const line of lines)if(line)this.log(line);if(pending.length>16384){this.log(pending.slice(0,16384));pending='';}},flush:()=>{if(pending)this.log(pending);}};};const out=output(),err=output();
  const finish=error=>{if(settled)return;settled=true;clearTimeout(timeout);clearInterval(heartbeat);clearTimeout(this.killTimer);out.flush();err.flush();if(this.child===child)this.child=null;error?reject(error):resolve();};
  child.stdout.setEncoding('utf8');child.stderr.setEncoding('utf8');child.stdout.on('data',out.write);child.stderr.on('data',err.write);child.once('error',finish);
  child.once('close',(code,signal)=>{if(this.cancelled||this.disposed)finish(Error('上线准备已停止。'));else if(timedOut)finish(Error(label+'超时（'+Math.round(limit/1000)+' 秒），本次进程已停止。'));else finish(code===0?null:Error(label+'未完成（'+(signal||'退出码 '+code)+'）。请查看日志。'));});
 });}
 async backupImages(){const source=path.join(this.root,'source/img');if(!fs.existsSync(source))return null;const files=[];const walk=async(folder)=>{for(const e of await fs.promises.readdir(folder,{withFileTypes:true})){this.checkCancelled();if(e.name==='thumb')continue;const full=path.join(folder,e.name);if(e.isSymbolicLink())throw Error('图片目录包含符号链接，已停止压缩。');if(e.isDirectory())await walk(full);else if(/\.(jpe?g|png)$/i.test(e.name))files.push(full);}};if(fs.lstatSync(source).isSymbolicLink())throw Error('图片目录不能是符号链接。');await walk(source);if(!files.length)return null;
  const relative='.cache/blog-studio-preparation/'+new Date().toISOString().replace(/[:.]/g,'-')+'-'+crypto.randomBytes(3).toString('hex'),dest=path.join(this.root,relative);let check=this.root;for(const part of relative.split('/')){check=path.join(check,part);if(fs.existsSync(check)&&fs.lstatSync(check).isSymbolicLink())throw Error('备份目录不能是符号链接。');}await fs.promises.mkdir(dest,{recursive:true});const copied=[];for(const file of files){this.checkCancelled();const name=path.relative(source,file),target=path.join(dest,'images',name);await fs.promises.mkdir(path.dirname(target),{recursive:true});await fs.promises.copyFile(file,target,fs.constants.COPYFILE_EXCL);copied.push(name);}await fs.promises.writeFile(path.join(dest,'manifest.json'),JSON.stringify({source:'source/img',files:copied},null,2)+'\n');return relative;}
 cancel(){if(!this.busy)return;this.cancelled=true;this.terminate(this.child);this.backend.onChange();}
 dispose(){this.disposed=true;this.cancel();}
}
module.exports={Preparation,STEPS,redact};
