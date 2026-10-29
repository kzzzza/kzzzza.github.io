"use strict";
const fs=require("node:fs"),path=require("node:path"),os=require("node:os"),http=require("node:http"),net=require("node:net"),cp=require("node:child_process");
function discoverContext(vaultRoot){
  let folder=path.resolve(vaultRoot);
  for(let i=0;i<8;i++){
    try{const pkg=JSON.parse(fs.readFileSync(path.join(folder,"package.json"),"utf8"));if((pkg.hexo||pkg.dependencies?.hexo)&&fs.existsSync(path.join(folder,"_config.yml")))return {vaultRoot:path.resolve(vaultRoot),hexoRoot:folder,gitRoot:null};}catch{}
    const parent=path.dirname(folder);if(parent===folder)break;folder=parent;
  }
  throw new Error("未找到 Hexo 项目；请在博客 source 笔记库中启用工作台。");
}
function exec(file,args,cwd,options={}) {
  return new Promise((resolve,reject)=>cp.execFile(file,args,{cwd,encoding:"utf8",timeout:15000,maxBuffer:4*1024*1024,windowsHide:true,...options},(error,stdout,stderr)=>{
    if(error){error.message=(stderr||error.message).trim();reject(error);}else resolve(stdout.replace(/[\r\n]+$/, ""));
  }));
}
function jsonGet(url,timeout=1600){return new Promise((resolve,reject)=>{const req=http.get(url,res=>{let body="";res.setEncoding("utf8");res.on("data",chunk=>{body+=chunk;if(body.length>8*1024*1024)req.destroy(new Error("预览信息过大。"));});res.on("end",()=>{try{if(res.statusCode!==200)throw new Error("预览服务未就绪。");resolve(JSON.parse(body));}catch(e){reject(e);}});});req.on("error",reject);req.setTimeout(timeout,()=>req.destroy(new Error("预览请求超时。")));});}
async function freePort(start){for(let port=start;port<start+20;port++){const available=await new Promise(resolve=>{const server=net.createServer();server.once("error",()=>resolve(false));server.listen(port,"127.0.0.1",()=>server.close(()=>resolve(true)));});if(available)return port;}throw new Error("没有可用的本地预览端口。");}
async function findNode(configured=""){
  const candidates=[configured];
  try{if(process.platform!=="win32")candidates.push(...(await exec(process.platform==="darwin"?"/bin/zsh":"/bin/sh",[process.platform==="darwin"?"-lic":"-lc","command -v node"],os.homedir(),{timeout:8000})).split(/\r?\n/).reverse());}catch{}
  if(!process.versions.electron)candidates.push(process.execPath);
  candidates.push("node","/opt/homebrew/bin/node","/usr/local/bin/node");
  for(const file of [...new Set(candidates.filter(Boolean))]){try{const version=await exec(file,["-p","JSON.stringify({version:process.version,electron:!!process.versions.electron})"],os.homedir(),{timeout:4000});const info=JSON.parse(version);if(!info.electron&&Number(info.version.slice(1).split(".")[0])>=22)return {path:file,version:info.version};}catch{}}
  throw new Error("未找到 Node.js 22+；请在工作台设置中填写 Node 可执行文件。");
}
class Backend {
  constructor(vaultRoot,pluginDir,settings={},onChange=()=>{}){this.context=discoverContext(vaultRoot);this.pluginDir=pluginDir;this.settings=settings;this.onChange=onChange;this.logs=[];this.state="stopped";this.child=null;this.server=null;this.starting=null;this.generation=0;}
  log(message){this.logs.push(String(message).replace(/\u001b\[[0-9;]*m/g,""));if(this.logs.length>240)this.logs.splice(0,this.logs.length-240);this.onChange();}
  async initialize(){this.node=await findNode(this.settings.nodePath);try{this.context.gitRoot=await exec("git",["rev-parse","--show-toplevel"],this.context.hexoRoot);}catch{}return this.context;}
  async gitInfo(){const cwd=this.context.gitRoot||this.context.hexoRoot;try{
    const raw=await exec("git",["status","--porcelain=v1","-z","--untracked-files=all"],cwd),records=raw.split("\0"),files=[];
    for(let i=0;i<records.length;i++){const row=records[i];if(!row)continue;files.push(row.slice(3));if(/[RC]/.test(row.slice(0,2)))i++;}
    let head="";try{head=await exec("git",["rev-parse","HEAD"],cwd);}catch{}
    return {branch:await exec("git",["branch","--show-current"],cwd),changes:new Set(files).size,head};
  }catch{return {branch:"未初始化",changes:0,head:""};}}
  async gitHistory(limit=80){const cwd=this.context.gitRoot||this.context.hexoRoot;return exec("git",["log","--all","--graph","--date-order","--no-color","--max-count="+Math.max(1,Math.min(1000,limit)),"--format=%x1e%h%x1f%H%x1f%d%x1f%s%x1f%cs"],cwd);}
  async gitCommit(hash){if(!/^[a-f0-9]{40,64}$/.test(hash))throw new Error("无效提交标识。");return exec("git",["show","--format=fuller","--stat","--no-renames",hash],this.context.gitRoot||this.context.hexoRoot);}
  readScaffold(type){const f=path.join(this.context.hexoRoot,"scaffolds",type==="thought"?"thought.md":"post.md");try{return fs.readFileSync(f,"utf8");}catch{return "---\ntitle: {{ title }}\ndate: {{ date }}\n---\n\n";}}
  widgets(){const dir=path.join(this.context.hexoRoot,"source/_widgets"),out=[];const walk=(folder,prefix="")=>{if(!fs.existsSync(folder))return;for(const e of fs.readdirSync(folder,{withFileTypes:true})){if(e.name.startsWith("."))continue;if(e.isDirectory())walk(path.join(folder,e.name),prefix+e.name+"/");else if(e.name.endsWith(".html"))out.push(prefix+e.name.slice(0,-5));}};walk(dir);return out.sort();}
  start(){if(this.starting)return this.starting;if(this.state==="running"&&this.server)return Promise.resolve(this.server);this.starting=this.startProcess().finally(()=>{this.starting=null;});return this.starting;}
  async startProcess(){
    const generation=++this.generation;
    this.state="starting";this.onChange();
    try{
      if(!this.node)await this.initialize();
      if(generation!==this.generation)throw new Error("预览启动已取消。");
      const port=await freePort(Number(this.settings.previewPort)||4000);
      if(generation!==this.generation)throw new Error("预览启动已取消。");
      this.log("启动 Hexo 草稿预览，端口 "+port+"…");
      const child=cp.spawn(this.node.path,[path.join(this.pluginDir,"preview.mjs"),"--root",this.context.hexoRoot,"--port",String(port)],{cwd:this.context.hexoRoot,env:{...process.env,PATH:path.dirname(this.node.path)+path.delimiter+(process.env.PATH||"")},stdio:["ignore","pipe","pipe"],windowsHide:true,detached:process.platform!=="win32"});
      this.child=child;
      const ready=await new Promise((resolve,reject)=>{
        let settled=false,buffer="";const timer=setTimeout(()=>finish(new Error("Hexo 启动超时，请查看运行日志。")),60000);
        const finish=(error,data)=>{if(settled)return;settled=true;clearTimeout(timer);error?reject(error):resolve(data);};
        child.stdout.on("data",chunk=>{buffer+=chunk.toString();let i;while((i=buffer.indexOf("\n"))>=0){const line=buffer.slice(0,i);buffer=buffer.slice(i+1);if(line.startsWith("AMBER_STUDIO_READY ")){try{finish(null,JSON.parse(line.slice(19)));}catch(e){finish(e);}}else this.log(line);}});
        child.stderr.on("data",chunk=>this.log(chunk.toString()));child.once("error",error=>finish(error));
        child.once("exit",(code,signal)=>{if(this.child===child){this.child=null;this.state="stopped";this.server=null;this.log("预览服务已退出"+(signal?"（"+signal+"）":"，退出码 "+code));}finish(new Error("预览服务启动失败，请查看日志。"));});
      });
      if(generation!==this.generation){throw new Error("预览启动已取消。");}
      this.server=ready;this.state="running";this.onChange();return ready;
    }catch(error){if(generation===this.generation){this.stop();this.state="error";this.log(error.message);}throw error;}
  }
  stop(){this.generation++;const child=this.child;this.child=null;this.server=null;this.state="stopped";if(child){try{if(process.platform!=="win32")process.kill(-child.pid,"SIGTERM");else child.kill("SIGTERM");}catch{try{child.kill();}catch{}}}this.onChange();}
  async manifest(){await this.start();return jsonGet(this.server.url.replace(/\/$/,"")+"/__amber_studio__/routes");}
}
module.exports={discoverContext,exec,jsonGet,freePort,findNode,Backend};
