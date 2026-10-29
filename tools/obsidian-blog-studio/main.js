"use strict";
const {Plugin,ItemView,Modal,Notice,Menu,TFile,TFolder,MarkdownView,PluginSettingTab,Setting,setIcon,setTooltip,parseYaml,stringifyYaml}=require("obsidian");
const path=require("node:path");
const {KINDS,SNIPPETS,filename,isArticle,publicationPath,category,renderScaffold,snippet,routeURL,filterArticles}=(() => { const module={exports:{}};
"use strict";
const KINDS = { project:"项目",paper:"论文",bug:"排错",toolchain:"工具链",guide:"指南" };
const SNIPPETS = { verse:"竖排引用·逐行",prose:"竖排引用·折列",lyrics:"横排引用",note:"高亮块",fold:"折叠块",label:"行内标签",widget:"Html 部件" };
function filename(title) {
  const text=String(title||"").trim().normalize("NFC");
  if(!text||text.length>150||/[\x00-\x1f/\\]/.test(text)||text.startsWith(".")||/[. ]$/.test(text))throw new Error("标题不能为空，且不能作为路径或隐藏文件名。");
  const safe=text.replace(/[<>:"|?*]+/g,"-").replace(/\s*-\s*/g,"-").replace(/-+/g,"-").replace(/^-|-$/g,"").replace(/\.md$/i,"");
  if(!safe||/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(safe))throw new Error("请更换文件标题。");
  return safe+".md";
}
function isArticle(path){return /^(?:_posts|_drafts)\/.+\.md$/i.test(path||"");}
function publicationPath(filePath,status){
  if(!['draft','published'].includes(status)||!isArticle(filePath)||/[\\\x00-\x1f]/.test(filePath))throw new Error("无效的文章发布状态或路径。");
  const relative=filePath.replace(/^_(?:posts|drafts)\//,'');if(relative.split('/').some(part=>!part||part==='.'||part==='..'))throw new Error("文章路径不能包含上级目录。");
  return (status==='published'?'_posts/':'_drafts/')+relative;
}
function category(path, metadata={}) { return path.startsWith("_drafts/")?"draft":metadata.section==="thoughts"?"thought":"post"; }
function renderScaffold(template,fields,codec) {
  const match=String(template||"").match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  const rendered=(match?.[1]||"").replace(/{{\s*title\s*}}/g,"BLOG_STUDIO_TITLE").replace(/{{\s*date\s*}}/g,"BLOG_STUDIO_DATE");
  const meta=(rendered.trim()?codec.parse(rendered):{})||{};
  meta.title=fields.title;meta.date=fields.date;
  if(fields.type==="thought"){meta.section="thoughts";delete meta.kind;delete meta.tags;}
  else {if(meta.section==="thoughts")delete meta.section;meta.kind=fields.kind||"guide";meta.tags=fields.tags||[];}
  if(fields.translate===false)meta.translate=false;else if(meta.translate===false)delete meta.translate;
  const body=match?String(template).slice(match[0].length):String(template||"");
  return "---\n"+codec.stringify(meta).trimEnd()+"\n---\n\n"+body.trimStart();
}
function snippet(kind, selection="", options={}) {
  if(!(kind in SNIPPETS))throw new Error("未知特殊格式。");
  const title=String(options.title||"").trim();
  if(/[\r\n]|%}/.test(title))throw new Error("出处或标题不能包含换行或结束符。");
  const level=["info","success","warning","danger","primary","default"].includes(options.level)?options.level:"info";
  let start,end;
  if(["verse","prose","lyrics"].includes(kind)) {start="{% verse"+(kind==="verse"?"":" "+kind)+(title?" @"+title:"")+" %}\n";end="\n{% endverse %}";}
  if(kind==="note"){start="{% note "+level+" %}\n";end="\n{% endnote %}";}
  if(kind==="fold"){start="{% fold "+level+" @"+(title||"展开查看")+" %}\n";end="\n{% endfold %}";}
  if(kind==="label"){start="{% label "+level+" @";end=" %}";}
  if(kind==="widget"){
    const id=String(options.widget||"").trim();
    if(!/^[\w\u3400-\u9fff/-]+$/.test(id)||id.includes(".."))throw new Error("请选择已有小部件。");
    const height=Math.max(80,Math.min(1600,Number(options.height)||460));
    start="{% widget "+id+" "+height+" @"+(title||id)+" %}\n";end="\n{% endwidget %}";
  }
  return {text:start+selection+end,cursor:start.length+(selection?selection.length:0)};
}
function routeURL(origin,route){
  const base=new URL(origin);if(!["http:","https:"].includes(base.protocol))throw new Error("预览地址必须使用 HTTP(S)。");
  const parts=String(route||"").replace(/^\/+/,"").split("/").map(s=>{try{return encodeURIComponent(decodeURIComponent(s));}catch{return encodeURIComponent(s);}});
  return new URL(parts.join("/"),base.href.endsWith("/")?base.href:base.href+"/").href;
}
function filterArticles(entries,filter,query=""){
  const q=query.trim().toLocaleLowerCase();
  return entries.filter(e=>(filter==="all"||e.category===filter)&&(!q||(e.title+" "+e.path).toLocaleLowerCase().includes(q))).sort((a,b)=>b.mtime-a.mtime||a.path.localeCompare(b.path,"zh-CN"));
}
module.exports={KINDS,SNIPPETS,filename,isArticle,publicationPath,category,renderScaffold,snippet,routeURL,filterArticles};

return module.exports; })();
const {Backend}=(() => { const module={exports:{}};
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

return module.exports; })();
const {Preparation,STEPS}=(() => { const module={exports:{}};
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

return module.exports; })();
const {ContentStore,imageMarkdown}=(() => { const module={exports:{}};
"use strict";
// First-party, filesystem-only content operations. YAML is supplied by the host.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const IMAGE_EXT=new Set(['.jpg','.jpeg','.png','.gif','.webp','.avif','.bmp','.svg']);
function clone(value){return typeof structuredClone==='function'?structuredClone(value):JSON.parse(JSON.stringify(value));}
function slug(value){const s=String(value||'').normalize('NFC').trim().replace(/[<>:"/\\|?*\x00-\x1f#%]/g,'-').replace(/\s+/g,'-').replace(/^[. -]+|[. -]+$/g,'').slice(0,90);return s||'untitled';}
function encode(value){return encodeURIComponent(value).replace(/[!'()*]/g,ch=>'%'+ch.charCodeAt(0).toString(16).toUpperCase());}
function webPath(value){return '/'+String(value).split('/').filter(Boolean).map(encode).join('/');}
function imageMarkdown(item){return '!['+String(item.alt||'图片').replace(/[\[\]\\\r\n]/g,'')+']('+item.url+')';}
function validURL(value,optional=false){if(optional&&!value)return;const s=String(value||'').trim();if(!s||/[\x00-\x20<>"']/.test(s)||!(/^(https?:\/\/|mailto:|\/[^/]|\/$|#[^\s]+)/i.test(s)))throw Error('请使用 http(s) 地址、站内 / 路径或邮件地址。');}
function object(value){return value&&typeof value==='object'&&!Array.isArray(value);}
function validateGallery(data){if(!object(data)||!Array.isArray(data.albums))throw Error('相册数据必须包含 albums 列表。');const ids=new Set();for(const a of data.albums){if(!object(a)||!String(a.name||'').trim()||!Array.isArray(a.photos))throw Error('请填写相册名称和照片列表。');if(a.id){if(ids.has(String(a.id)))throw Error('相册标识不能重复。');ids.add(String(a.id));}for(const p of a.photos){if(!object(p)||typeof p.src!=='string')throw Error('照片缺少图片地址。');validURL(p.src);}if(a.cover)validURL(a.cover);}}
function validateLinks(data){for(const key of ['friends','nav','link_groups'])if(!Array.isArray(data[key]))throw Error(key+' 必须是列表。');if(data.link_groups.some(g=>typeof g!=='string'||!g.trim())||new Set(data.link_groups).size!==data.link_groups.length)throw Error('分组标识必须填写且不能重复。');for(const item of data.friends){if(!object(item)||!String(item.title||'').trim())throw Error('请填写链接名称。');validURL(item.link);validURL(item.avatar,true);if(item.link_en)validURL(item.link_en);}for(const item of data.nav){if(!object(item)||!String(item.text||'').trim())throw Error('请填写菜单名称。');validURL(item.url);}}
// Replace only a top-level field, preserving every unrelated section verbatim.
function patchFields(raw,patch,yaml){let text=raw;const newline=raw.includes('\r\n')?'\r\n':'\n';for(const [key,value] of Object.entries(patch)){if(!/^[a-z_]+$/.test(key))throw Error('无效配置字段。');const lines=text.split(/\r?\n/),start=lines.findIndex(l=>new RegExp('^'+key+':(?:\\s|$)').test(l));let end=start+1;if(start>=0){while(end<lines.length&&!/^[^\s#]/.test(lines[end]))end++;while(end>start+1&&/^\s*(?:#.*)?$/.test(lines[end-1]))end--;}
 const block=yaml.stringify({[key]:value}).trimEnd().split(/\r?\n/);if(start<0){if(lines.at(-1)!=='')lines.push('');lines.push(...block,'');}else lines.splice(start,end-start,...block);text=lines.join(newline);}
 const parsed=yaml.parse(text)||{},previous=yaml.parse(raw)||{};for(const [key,value] of Object.entries(previous))if(!Object.hasOwn(patch,key)&&JSON.stringify(parsed[key])!==JSON.stringify(value))throw Error('保存会影响其他配置，已停止。请检查 YAML 引用。');return text.endsWith(newline)?text:text+newline;}
class ContentStore {
 constructor(root,yaml){this.root=path.resolve(root);this.source=path.join(this.root,'source');this.yaml=yaml;}
 safe(relative){const target=path.resolve(this.source,relative);if(target!==this.source&&!target.startsWith(this.source+path.sep))throw Error('资源路径超出 source。');let current=this.source;for(const part of path.relative(this.source,target).split(path.sep)){current=path.join(current,part);if(fs.existsSync(current)&&fs.lstatSync(current).isSymbolicLink())throw Error('不支持写入符号链接目录。');}return target;}
 read(file,fallback={}){const raw=fs.existsSync(file)?fs.readFileSync(file,'utf8'):'';const data=raw?this.yaml.parse(raw):clone(fallback);if(!object(data))throw Error('配置不是有效的 YAML 对象。');return {file,raw,data};}
 gallery(){const s=this.read(this.safe('_data/gallery.yml'),{albums:[]});validateGallery(s.data);return s;}
 links(){const config=this.read(path.join(this.root,'_config.yml')),theme=String(config.data.theme||'');if(!/^[a-zA-Z0-9_-]+$/.test(theme))throw Error('无法识别主题名称。');const base=this.read(path.join(this.root,'themes',theme,'_config.yml')).data,s=this.read(path.join(this.root,'_config.'+theme+'.yml'));const merged={...base,...s.data,...(config.data.theme_config||{})};if(['friends','nav','link_groups'].some(k=>Object.hasOwn(config.data.theme_config||{},k)))throw Error('请先将 theme_config 中的导航字段移入主题独立配置，避免写入被覆盖。');s.data={...s.data,friends:clone(merged.friends||[]),nav:clone(merged.nav||[]),link_groups:clone(merged.link_groups||[])};validateLinks(s.data);return s;}
 save(snapshot,data,keys){if(fs.existsSync(snapshot.file)&&fs.lstatSync(snapshot.file).isSymbolicLink())throw Error('不支持写入符号链接。');const current=fs.existsSync(snapshot.file)?fs.readFileSync(snapshot.file,'utf8'):'';if(current!==snapshot.raw)throw Error('文件已被其他编辑器修改。请重新载入后再编辑，当前修改尚未保存。');const patch={};for(const k of keys)if(JSON.stringify(data[k])!==JSON.stringify(snapshot.data[k]))patch[k]=data[k];if(!Object.keys(patch).length)return snapshot;
 const text=patchFields(current,patch,this.yaml),temp=snapshot.file+'.amber-'+crypto.randomBytes(6).toString('hex')+'.tmp';fs.mkdirSync(path.dirname(snapshot.file),{recursive:true});try{fs.writeFileSync(temp,text,{flag:'wx',mode:fs.existsSync(snapshot.file)?fs.statSync(snapshot.file).mode&0o777:0o644});if((fs.existsSync(snapshot.file)?fs.readFileSync(snapshot.file,'utf8'):'')!==current)throw Error('文件刚被修改，保存已取消。');fs.renameSync(temp,snapshot.file);}finally{if(fs.existsSync(temp))fs.unlinkSync(temp);}return {...snapshot,raw:text,data:clone(data)};}
 saveGallery(snapshot,data){validateGallery(data);return this.save(snapshot,data,['albums']);}
 saveLinks(snapshot,data){validateLinks(data);return this.save(snapshot,data,['friends','nav','link_groups']);}
 albumFolder(album,index){if(album.id)return slug(album.id);const cover=String(album.cover||''),match=cover.match(/^\/img\/gallery\/([^/]+)\/[^/]+$/);return match?slug(match[1]):slug(album.name)+'-'+(index+1);}
 async importImages(files,folder){this.safe(folder);const prepared=[];for(const file of files){const originalExt=path.extname(String(file.name||'')),ext=originalExt.toLowerCase();if(!IMAGE_EXT.has(ext))throw Error('不支持的图片格式：'+file.name);const bytes=Buffer.from(await file.arrayBuffer());if(!bytes.length)throw Error('图片为空。');prepared.push({name:slug(path.basename(file.name,originalExt)),ext,bytes,alt:path.basename(file.name,originalExt)});}
 const written=[];try{for(const item of prepared){const prefix=folder+'/'+item.name;let relative=prefix+item.ext,n=1;while(fs.existsSync(this.safe(relative)))relative=prefix+'-'+n+++item.ext;fs.mkdirSync(path.dirname(this.safe(relative)),{recursive:true});fs.writeFileSync(this.safe(relative),item.bytes,{flag:'wx'});written.push({path:relative,url:webPath(relative),alt:item.alt});}return written;}catch(error){for(const item of written)fs.unlinkSync(this.safe(item.path));throw error;}}
 draftPath(kind){if(!['gallery','links'].includes(kind))throw Error('未知编辑器。');const dir=path.join(this.root,'.cache','blog-studio-drafts');for(const folder of [path.join(this.root,'.cache'),dir])if(fs.existsSync(folder)&&fs.lstatSync(folder).isSymbolicLink())throw Error('草稿目录不能是符号链接。');return path.join(dir,kind+'.json');}
 readDraft(kind){const file=this.draftPath(kind);if(!fs.existsSync(file))return null;return JSON.parse(fs.readFileSync(file,'utf8'));}
 writeDraft(kind,state){const file=this.draftPath(kind);fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,JSON.stringify(state),{mode:0o600});}
 clearDraft(kind){const file=this.draftPath(kind);if(fs.existsSync(file))fs.unlinkSync(file);}
 articleFolder(file){if(!/^(?:_posts|_drafts)\/.+\.md$/i.test(file))throw Error('请选择博客文章。');const relative=file.replace(/^_(posts|drafts)\//,'').replace(/\.md$/i,'').split('/').map(slug).join('/');return 'img/image_blog/'+relative;}
 resourceURL(src,adapter){if(/^https?:\/\//i.test(src))return src;try{const relative=decodeURIComponent(String(src).split(/[?#]/)[0]).replace(/^\/+/,''),target=this.safe(relative);return adapter.getResourcePath(path.relative(this.source,target).split(path.sep).join('/'));}catch{return '';}}
 albumLink(album){return '/gallery/#album='+encode(album.id||album.cover||'');}
}
module.exports={ContentStore,slug,webPath,imageMarkdown,patchFields,validateGallery,validateLinks,clone};

return module.exports; })();
const {createEditors,GALLERY,LINKS}=(() => { const module={exports:{}};
"use strict";
const {clone}=(() => { const module={exports:{}};
"use strict";
// First-party, filesystem-only content operations. YAML is supplied by the host.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const IMAGE_EXT=new Set(['.jpg','.jpeg','.png','.gif','.webp','.avif','.bmp','.svg']);
function clone(value){return typeof structuredClone==='function'?structuredClone(value):JSON.parse(JSON.stringify(value));}
function slug(value){const s=String(value||'').normalize('NFC').trim().replace(/[<>:"/\\|?*\x00-\x1f#%]/g,'-').replace(/\s+/g,'-').replace(/^[. -]+|[. -]+$/g,'').slice(0,90);return s||'untitled';}
function encode(value){return encodeURIComponent(value).replace(/[!'()*]/g,ch=>'%'+ch.charCodeAt(0).toString(16).toUpperCase());}
function webPath(value){return '/'+String(value).split('/').filter(Boolean).map(encode).join('/');}
function imageMarkdown(item){return '!['+String(item.alt||'图片').replace(/[\[\]\\\r\n]/g,'')+']('+item.url+')';}
function validURL(value,optional=false){if(optional&&!value)return;const s=String(value||'').trim();if(!s||/[\x00-\x20<>"']/.test(s)||!(/^(https?:\/\/|mailto:|\/[^/]|\/$|#[^\s]+)/i.test(s)))throw Error('请使用 http(s) 地址、站内 / 路径或邮件地址。');}
function object(value){return value&&typeof value==='object'&&!Array.isArray(value);}
function validateGallery(data){if(!object(data)||!Array.isArray(data.albums))throw Error('相册数据必须包含 albums 列表。');const ids=new Set();for(const a of data.albums){if(!object(a)||!String(a.name||'').trim()||!Array.isArray(a.photos))throw Error('请填写相册名称和照片列表。');if(a.id){if(ids.has(String(a.id)))throw Error('相册标识不能重复。');ids.add(String(a.id));}for(const p of a.photos){if(!object(p)||typeof p.src!=='string')throw Error('照片缺少图片地址。');validURL(p.src);}if(a.cover)validURL(a.cover);}}
function validateLinks(data){for(const key of ['friends','nav','link_groups'])if(!Array.isArray(data[key]))throw Error(key+' 必须是列表。');if(data.link_groups.some(g=>typeof g!=='string'||!g.trim())||new Set(data.link_groups).size!==data.link_groups.length)throw Error('分组标识必须填写且不能重复。');for(const item of data.friends){if(!object(item)||!String(item.title||'').trim())throw Error('请填写链接名称。');validURL(item.link);validURL(item.avatar,true);if(item.link_en)validURL(item.link_en);}for(const item of data.nav){if(!object(item)||!String(item.text||'').trim())throw Error('请填写菜单名称。');validURL(item.url);}}
// Replace only a top-level field, preserving every unrelated section verbatim.
function patchFields(raw,patch,yaml){let text=raw;const newline=raw.includes('\r\n')?'\r\n':'\n';for(const [key,value] of Object.entries(patch)){if(!/^[a-z_]+$/.test(key))throw Error('无效配置字段。');const lines=text.split(/\r?\n/),start=lines.findIndex(l=>new RegExp('^'+key+':(?:\\s|$)').test(l));let end=start+1;if(start>=0){while(end<lines.length&&!/^[^\s#]/.test(lines[end]))end++;while(end>start+1&&/^\s*(?:#.*)?$/.test(lines[end-1]))end--;}
 const block=yaml.stringify({[key]:value}).trimEnd().split(/\r?\n/);if(start<0){if(lines.at(-1)!=='')lines.push('');lines.push(...block,'');}else lines.splice(start,end-start,...block);text=lines.join(newline);}
 const parsed=yaml.parse(text)||{},previous=yaml.parse(raw)||{};for(const [key,value] of Object.entries(previous))if(!Object.hasOwn(patch,key)&&JSON.stringify(parsed[key])!==JSON.stringify(value))throw Error('保存会影响其他配置，已停止。请检查 YAML 引用。');return text.endsWith(newline)?text:text+newline;}
class ContentStore {
 constructor(root,yaml){this.root=path.resolve(root);this.source=path.join(this.root,'source');this.yaml=yaml;}
 safe(relative){const target=path.resolve(this.source,relative);if(target!==this.source&&!target.startsWith(this.source+path.sep))throw Error('资源路径超出 source。');let current=this.source;for(const part of path.relative(this.source,target).split(path.sep)){current=path.join(current,part);if(fs.existsSync(current)&&fs.lstatSync(current).isSymbolicLink())throw Error('不支持写入符号链接目录。');}return target;}
 read(file,fallback={}){const raw=fs.existsSync(file)?fs.readFileSync(file,'utf8'):'';const data=raw?this.yaml.parse(raw):clone(fallback);if(!object(data))throw Error('配置不是有效的 YAML 对象。');return {file,raw,data};}
 gallery(){const s=this.read(this.safe('_data/gallery.yml'),{albums:[]});validateGallery(s.data);return s;}
 links(){const config=this.read(path.join(this.root,'_config.yml')),theme=String(config.data.theme||'');if(!/^[a-zA-Z0-9_-]+$/.test(theme))throw Error('无法识别主题名称。');const base=this.read(path.join(this.root,'themes',theme,'_config.yml')).data,s=this.read(path.join(this.root,'_config.'+theme+'.yml'));const merged={...base,...s.data,...(config.data.theme_config||{})};if(['friends','nav','link_groups'].some(k=>Object.hasOwn(config.data.theme_config||{},k)))throw Error('请先将 theme_config 中的导航字段移入主题独立配置，避免写入被覆盖。');s.data={...s.data,friends:clone(merged.friends||[]),nav:clone(merged.nav||[]),link_groups:clone(merged.link_groups||[])};validateLinks(s.data);return s;}
 save(snapshot,data,keys){if(fs.existsSync(snapshot.file)&&fs.lstatSync(snapshot.file).isSymbolicLink())throw Error('不支持写入符号链接。');const current=fs.existsSync(snapshot.file)?fs.readFileSync(snapshot.file,'utf8'):'';if(current!==snapshot.raw)throw Error('文件已被其他编辑器修改。请重新载入后再编辑，当前修改尚未保存。');const patch={};for(const k of keys)if(JSON.stringify(data[k])!==JSON.stringify(snapshot.data[k]))patch[k]=data[k];if(!Object.keys(patch).length)return snapshot;
 const text=patchFields(current,patch,this.yaml),temp=snapshot.file+'.amber-'+crypto.randomBytes(6).toString('hex')+'.tmp';fs.mkdirSync(path.dirname(snapshot.file),{recursive:true});try{fs.writeFileSync(temp,text,{flag:'wx',mode:fs.existsSync(snapshot.file)?fs.statSync(snapshot.file).mode&0o777:0o644});if((fs.existsSync(snapshot.file)?fs.readFileSync(snapshot.file,'utf8'):'')!==current)throw Error('文件刚被修改，保存已取消。');fs.renameSync(temp,snapshot.file);}finally{if(fs.existsSync(temp))fs.unlinkSync(temp);}return {...snapshot,raw:text,data:clone(data)};}
 saveGallery(snapshot,data){validateGallery(data);return this.save(snapshot,data,['albums']);}
 saveLinks(snapshot,data){validateLinks(data);return this.save(snapshot,data,['friends','nav','link_groups']);}
 albumFolder(album,index){if(album.id)return slug(album.id);const cover=String(album.cover||''),match=cover.match(/^\/img\/gallery\/([^/]+)\/[^/]+$/);return match?slug(match[1]):slug(album.name)+'-'+(index+1);}
 async importImages(files,folder){this.safe(folder);const prepared=[];for(const file of files){const originalExt=path.extname(String(file.name||'')),ext=originalExt.toLowerCase();if(!IMAGE_EXT.has(ext))throw Error('不支持的图片格式：'+file.name);const bytes=Buffer.from(await file.arrayBuffer());if(!bytes.length)throw Error('图片为空。');prepared.push({name:slug(path.basename(file.name,originalExt)),ext,bytes,alt:path.basename(file.name,originalExt)});}
 const written=[];try{for(const item of prepared){const prefix=folder+'/'+item.name;let relative=prefix+item.ext,n=1;while(fs.existsSync(this.safe(relative)))relative=prefix+'-'+n+++item.ext;fs.mkdirSync(path.dirname(this.safe(relative)),{recursive:true});fs.writeFileSync(this.safe(relative),item.bytes,{flag:'wx'});written.push({path:relative,url:webPath(relative),alt:item.alt});}return written;}catch(error){for(const item of written)fs.unlinkSync(this.safe(item.path));throw error;}}
 draftPath(kind){if(!['gallery','links'].includes(kind))throw Error('未知编辑器。');const dir=path.join(this.root,'.cache','blog-studio-drafts');for(const folder of [path.join(this.root,'.cache'),dir])if(fs.existsSync(folder)&&fs.lstatSync(folder).isSymbolicLink())throw Error('草稿目录不能是符号链接。');return path.join(dir,kind+'.json');}
 readDraft(kind){const file=this.draftPath(kind);if(!fs.existsSync(file))return null;return JSON.parse(fs.readFileSync(file,'utf8'));}
 writeDraft(kind,state){const file=this.draftPath(kind);fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,JSON.stringify(state),{mode:0o600});}
 clearDraft(kind){const file=this.draftPath(kind);if(fs.existsSync(file))fs.unlinkSync(file);}
 articleFolder(file){if(!/^(?:_posts|_drafts)\/.+\.md$/i.test(file))throw Error('请选择博客文章。');const relative=file.replace(/^_(posts|drafts)\//,'').replace(/\.md$/i,'').split('/').map(slug).join('/');return 'img/image_blog/'+relative;}
 resourceURL(src,adapter){if(/^https?:\/\//i.test(src))return src;try{const relative=decodeURIComponent(String(src).split(/[?#]/)[0]).replace(/^\/+/,''),target=this.safe(relative);return adapter.getResourcePath(path.relative(this.source,target).split(path.sep).join('/'));}catch{return '';}}
 albumLink(album){return '/gallery/#album='+encode(album.id||album.cover||'');}
}
module.exports={ContentStore,slug,webPath,imageMarkdown,patchFields,validateGallery,validateLinks,clone};

return module.exports; })();
const GALLERY='amber-blog-gallery',LINKS='amber-blog-links';
function createEditors({ItemView,Setting,FormModal,Notice,button,header}){
 class ContentEditor extends ItemView {
  constructor(leaf,plugin){super(leaf);this.plugin=plugin;this.dirty=false;this.selection=null;}
  getState(){return this.snapshot&&this.dirty?{draft:clone(this.data),base:this.snapshot.raw,selection:this.selection}:{selection:this.selection};}
  async setState(state,result){await super.setState(state,result);if(!this.snapshot)this.read();this.selection=state?.selection??null;if(state?.draft){this.data=clone(state.draft);this.snapshot.raw=state.base;this.dirty=true;}this.render();}
  async onOpen(){this.contentEl.addClass('bs-panel','bs-content-editor');try{this.read(false);const state=this.plugin.content.readDraft(this.kind);if(state?.draft){this.data=clone(state.draft);this.snapshot.raw=state.base;this.dirty=true;this.selection=state.selection??null;if(state.tab)this.tab=state.tab;}}catch(e){this.error=e.message;}this.render();}
  onClose(){if(this.dirty&&this.snapshot){try{this.plugin.content.writeDraft(this.kind,this.getState());}catch(e){new Notice("未保存表单备份失败："+e.message);}}}
  read(clear=true){if(clear)this.plugin.content.clearDraft(this.kind);this.snapshot=this.kind==='gallery'?this.plugin.content.gallery():this.plugin.content.links();this.data=clone(this.snapshot.data);this.dirty=false;this.error=null;}
  changed(){this.dirty=true;this.statusEl?.setText('有未保存修改');this.app.workspace.requestSaveLayout();}
  async save(){if(this.saving)return;this.saving=true;try{this.snapshot=this.kind==='gallery'?this.plugin.content.saveGallery(this.snapshot,this.data):this.plugin.content.saveLinks(this.snapshot,this.data);this.dirty=false;this.error=null;this.plugin.content.clearDraft(this.kind);this.app.workspace.requestSaveLayout();this.render();new Notice('已保存到博客源文件。');}finally{this.saving=false;}}
  discard(action){if(!this.dirty){action();return;}new FormModal(this.app,'放弃未保存修改？',(root,modal)=>{root.createEl('p',{text:'仅放弃本次表单修改；已导入的图片文件会保留。'});button(root,'继续编辑',()=>modal.close());button(root,'放弃修改',()=>{modal.close();action();});}).open();}
  field(parent,name,value,change,multi=false){const s=new Setting(parent).setName(name);const build=t=>{t.setValue(String(value??''));t.onChange(v=>{change(v);this.changed();});if(multi)t.inputEl.rows=3;};if(multi)s.addTextArea(build);else s.addText(build);return s;}
  bar(title){const root=this.contentEl;root.empty();const head=root.createDiv({cls:'bs-editor-head'});header(head,title);const actions=head.createDiv({cls:'bs-action-row'});button(actions,'保存',()=>this.save(),'bs-button is-primary');button(actions,'重新载入',()=>this.discard(()=>{this.read();this.render();}));button(actions,'站点预览',()=>this.plugin.previewPage(this.kind==='gallery'?'gallery/':'links/'));this.statusEl=head.createDiv({cls:'bs-hint',text:this.dirty?'有未保存修改':'已保存'});if(this.error)root.createDiv({cls:'bs-error',text:this.error});return root;}
 }
 class GalleryEditor extends ContentEditor {
  constructor(leaf,plugin){super(leaf,plugin);this.kind='gallery';}
  getViewType(){return GALLERY;}getDisplayText(){return '相册编辑器';}getIcon(){return 'images';}
  render(){if(!this.contentEl.isConnected)return;const root=this.bar('相册');if(!this.data){root.createDiv({cls:'bs-empty',text:this.error||'相册尚未载入。'});return;}
   const tools=root.createDiv({cls:'bs-action-row'});button(tools,'＋ 新相册',()=>this.newAlbum());if(this.selection!==null)button(tools,'全部相册',()=>{this.selection=null;this.render();});
   if(this.selection===null||!this.data.albums[this.selection]){const grid=root.createDiv({cls:'bs-album-grid'});this.data.albums.forEach((album,i)=>{const card=button(grid,'',()=>{this.selection=i;this.render();},'bs-album-card',album.name);this.image(card,album.cover);const box=card.createDiv();box.createEl('h3',{text:album.name});box.createDiv({cls:'bs-hint',text:(album.photos||[]).length+' 张照片'});if(album.description)box.createEl('p',{text:album.description});});if(!this.data.albums.length)grid.createDiv({cls:'bs-empty',text:'还没有相册，点击“新相册”开始。'});return;}
   const album=this.data.albums[this.selection],info=root.createDiv({cls:'bs-editor-form'});this.field(info,'相册名称',album.name,v=>album.name=v);this.field(info,'相册描述',album.description,v=>album.description=v,true);info.createDiv({cls:'bs-path',text:'图片目录 · img/gallery/'+this.plugin.content.albumFolder(album,this.selection)});
   const add=root.createDiv({cls:'bs-dropzone'});add.createSpan({text:'将图片拖到这里，或 '});button(add,'添加照片',()=>input.click());const input=add.createEl('input',{attr:{type:'file',accept:'image/jpeg,image/png,image/webp,image/gif,image/avif,image/bmp,image/svg+xml',multiple:''}});input.hidden=true;input.addEventListener('change',()=>{void this.addFiles([...input.files]).catch(e=>new Notice(e.message));input.value='';});
   add.addEventListener('dragover',e=>{if(e.dataTransfer?.types.includes('Files')){e.preventDefault();e.stopPropagation();add.addClass('is-over');}});add.addEventListener('dragleave',()=>add.removeClass('is-over'));add.addEventListener('drop',e=>{e.preventDefault();e.stopPropagation();add.removeClass('is-over');void this.addFiles([...e.dataTransfer.files]).catch(e=>new Notice(e.message));});
   add.addEventListener('paste',e=>{const files=[...(e.clipboardData?.files||[])];if(files.length){e.preventDefault();e.stopPropagation();void this.addFiles(files).catch(error=>new Notice(error.message));}});add.tabIndex=0;add.setAttribute('aria-label','照片导入区，可拖入或粘贴图片');
   root.createDiv({cls:'bs-hint',text:'图片按相册归档，导入后保留原文件；修改描述或封面后点击保存。点击导入区可粘贴剪贴板图片。'});
   const grid=root.createDiv({cls:'bs-photo-grid'});album.photos.forEach((photo,i)=>{const card=grid.createDiv({cls:'bs-photo-card'});this.image(card,photo.src);card.createDiv({cls:'bs-path',text:photo.src});this.field(card,'照片描述',photo.caption,v=>photo.caption=v,true);const actions=card.createDiv({cls:'bs-action-row'});button(actions,album.cover===photo.src?'当前封面':'设为封面',()=>{album.cover=photo.src;this.changed();this.render();});new Setting(card).setName('显示水印').addToggle(t=>t.setValue(photo.watermark===true).onChange(v=>{photo.watermark=v;this.changed();}));});
  }
  image(parent,src){if(!src){parent.createDiv({cls:'bs-image-placeholder',text:'暂无封面'});return;}const img=parent.createEl('img',{attr:{src:this.plugin.content.resourceURL(src,this.app.vault.adapter),alt:'',loading:'lazy'}});img.addEventListener('error',()=>{img.addClass('is-missing');img.alt='图片暂不可用';});}
  newAlbum(){new FormModal(this.app,'新相册',(root,modal)=>{const model={name:'',description:''};new Setting(root).setName('相册名称').addText(t=>{t.inputEl.focus();t.onChange(v=>model.name=v.trim());});new Setting(root).setName('描述').addTextArea(t=>t.onChange(v=>model.description=v));button(root,'创建相册',()=>{if(!model.name)throw Error('请填写相册名称。');const id='album-'+window.moment().format('YYYYMMDD-HHmmss')+'-'+Math.random().toString(36).slice(2,6);this.data.albums.push({...model,id,cover:'',photos:[]});this.selection=this.data.albums.length-1;this.changed();modal.close();this.render();},'bs-button is-primary');}).open();}
  async addFiles(files){if(this.importing)return;if(!files.length)return;const album=this.data.albums[this.selection];if(!album)throw Error('请先选择相册。');this.importing=true;try{const imported=await this.plugin.content.importImages(files,'img/gallery/'+this.plugin.content.albumFolder(album,this.selection));album.photos.push(...imported.map(i=>({src:i.url,caption:'',watermark:false})));if(!album.cover)album.cover=imported[0].url;this.changed();this.render();new Notice('已导入 '+imported.length+' 张照片，点击保存更新相册。');}finally{this.importing=false;}}
 }
 class LinksEditor extends ContentEditor {
  constructor(leaf,plugin){super(leaf,plugin);this.kind='links';this.tab='friends';}
  getViewType(){return LINKS;}getDisplayText(){return '链接导航编辑器';}getIcon(){return 'compass';}
  getState(){return {...super.getState(),tab:this.tab};}
  async setState(state,result){this.tab=state?.tab==='nav'?'nav':'friends';await super.setState(state,result);}
  render(){if(!this.contentEl.isConnected)return;const root=this.bar('链接导航');if(!this.data)return;const tabs=root.createDiv({cls:'bs-filter-row'});for(const [key,title] of [['friends','链接导航'],['nav','首页菜单']])button(tabs,title,()=>{this.tab=key;this.render();},'bs-filter'+(this.tab===key?' is-active':''));
   if(this.tab==='friends'){const groups=root.createDiv();this.field(groups,'分组顺序（逗号分隔）',this.data.link_groups.join(', '),v=>{this.data.link_groups=v.split(/[,，]/).map(x=>x.trim()).filter(Boolean);});root.createDiv({cls:'bs-hint',text:'分组标识对应主题语言文件中的名称；新增分组没有翻译时显示标识本身。'});}
   button(root,'＋ 添加'+(this.tab==='friends'?'链接':'菜单'),()=>{this.data[this.tab].push(this.tab==='friends'?{title:'新链接',intro:'',link:'https://example.com',group:this.data.link_groups[0]||'site'}:{text:'新菜单',url:'/'});this.changed();this.render();});
   const list=root.createDiv({cls:'bs-links-list'});this.data[this.tab].forEach((entry,i)=>{const card=list.createDiv({cls:'bs-link-card'}),tools=card.createDiv({cls:'bs-link-tools'});tools.createEl('h3',{text:(i+1)+'. '+(entry.title||entry.text)});const reorder=(delta)=>{const items=this.data[this.tab],j=i+delta;if(j<0||j>=items.length)return;[items[i],items[j]]=[items[j],items[i]];this.changed();this.render();};const up=button(tools,'↑',()=>reorder(-1),'bs-button','向上移动');up.disabled=i===0;const down=button(tools,'↓',()=>reorder(1),'bs-button','向下移动');down.disabled=i===this.data[this.tab].length-1;button(tools,'移除',()=>{this.data[this.tab].splice(i,1);this.changed();this.render();});
    const fields=this.tab==='friends'?[['title','名称'],['link','网址'],['intro','描述'],['group','分组标识'],['avatar','头像地址（可选）']]:[['text','名称 / 语言键'],['url','地址']];for(const [key,name] of fields)this.field(card,name,entry[key],v=>entry[key]=v);
    if(this.tab==='friends'){const more=card.createEl('details');more.createEl('summary',{text:'英文页面字段（可选）'});for(const [key,name] of [['title_en','英文名称'],['intro_en','英文描述'],['link_en','英文地址']])this.field(more,name,entry[key],v=>{if(v)entry[key]=v;else delete entry[key];});}
   });root.createDiv({cls:'bs-hint',text:'只更新导航字段，身份信息和其他主题设置保持原样。主题配置保存后，需要重启本地预览才能看到新配置。'});
  }
 }
 return {GalleryEditor,LinksEditor};
}
module.exports={createEditors,GALLERY,LINKS};

return module.exports; })();
const NAV="amber-blog-navigation",STUDIO="amber-blog-studio",LOG="amber-blog-log",GRAPH="amber-blog-history";
const DEFAULTS={nodePath:"",previewPort:4000,notesVault:"Notes",entryFile:"_dashboard/博客索引.md",openOnStartup:true};
function icon(parent,name){const el=parent.createSpan({cls:"bs-icon"});setIcon(el,name);return el;}
function button(parent,text,action,cls="bs-button",title=text){const el=parent.createEl("button",{text,cls,attr:{type:"button",title,"aria-label":title}});el.addEventListener("click",event=>{event.preventDefault();event.stopPropagation();Promise.resolve().then(()=>action(event)).catch(error=>{console.error("Blog Studio:",error);new Notice(error.message||"操作未完成，请查看日志。");});});return el;}
function iconAction(parent,glyph,label,description,action,cls=""){
  const tooltip=label+" · "+description,el=button(parent,"",action,"bs-button bs-icon-only "+cls,tooltip);
  icon(el,glyph).setAttribute("aria-hidden","true");el.removeAttribute("title");el.setAttribute("data-bs-action",label);setTooltip(el,tooltip,{placement:"top"});return el;
}
const SNIPPET_UI={verse:["columns-3","Vertical Lines"],prose:["wrap-text","Vertical Wrap"],lyrics:["align-left","Horizontal"],note:["highlighter","Callout"],fold:["chevrons-up-down","Fold"],label:["tag","Label"],widget:["code-xml","HTML Widget"]};
const PREPARATION_UI={translate:["languages","Translate"],font:["type","Fonts"],images:["image-down","Compress"]};
function header(parent,title,sub){const box=parent.createDiv({cls:"bs-heading"});box.createEl("h2",{text:title});return box;}
function section(parent,title){const el=parent.createDiv({cls:"bs-section"});el.createDiv({cls:"bs-section-title",text:title});return el;}
class FormModal extends Modal {
  constructor(app,title,build){super(app);this.title=title;this.build=build;}
  onOpen(){this.contentEl.addClass("bs-modal");this.contentEl.createEl("h2",{text:this.title});this.build(this.contentEl,this);}
  onClose(){this.contentEl.empty();}
}
const {GalleryEditor,LinksEditor}=createEditors({ItemView,Setting,FormModal,Notice,button,header});
class Navigation extends ItemView {
  constructor(leaf,plugin){super(leaf);this.plugin=plugin;this.filter="all";this.query="";}
  getViewType(){return NAV;}getDisplayText(){return "博客文章";}getIcon(){return "notebook-pen";}
  getState(){return {filter:this.filter,query:this.query};}
  async setState(state,result){this.filter=["all","draft","post","thought"].includes(state?.filter)?state.filter:"all";this.query=state?.query||"";await super.setState(state,result);this.render();}
  async onOpen(){this.contentEl.addClass("bs-panel","bs-navigation");this.render();}
  render(){
    if(!this.contentEl.isConnected)return;
    const focused=this.contentEl.querySelector("input")===document.activeElement,pos=focused?document.activeElement.selectionStart:null;
    this.contentEl.empty();const root=this.contentEl;header(root,"blog","WRITING / WORKSPACE");
    const create=root.createDiv({cls:"bs-action-row"});button(create,"＋ 笔记",()=>this.plugin.newArticle("post"));button(create,"＋ 随想",()=>this.plugin.newArticle("thought"));
    const search=root.createEl("input",{cls:"bs-search",attr:{type:"search",placeholder:"搜索标题或路径…","aria-label":"搜索博客文章"}});search.value=this.query;
    search.addEventListener("input",()=>{this.query=search.value;this.render();});
    const tabs=root.createDiv({cls:"bs-filter-row"});for(const [value,label] of [["all","全部"],["draft","草稿"],["post","笔记"],["thought","随想"]])button(tabs,label,()=>{this.filter=value;this.render();},"bs-filter"+(this.filter===value?" is-active":""));
    const all=this.plugin.articles(),items=filterArticles(all,this.filter,this.query),list=root.createDiv({cls:"bs-article-list"});
    for(const item of items){const el=button(list,"",()=>this.plugin.openArticle(item.path),"bs-article"+(this.plugin.currentPath===item.path?" is-active":""),item.path);icon(el,item.category==="draft"?"file-pen-line":item.category==="thought"?"feather":"file-text");const text=el.createDiv({cls:"bs-article-text"});text.createSpan({cls:"bs-article-title",text:item.title});text.createSpan({cls:"bs-article-meta",text:(item.category==="draft"?"草稿":item.category==="thought"?"随想":KINDS[item.meta.kind]||"笔记")+" · "+window.moment(item.mtime).format("MM.DD")});this.plugin.bindFileMenu(el,item.file);}
    if(!items.length)list.createDiv({cls:"bs-empty",text:"没有匹配的文章，可在上方新建。"});
    const foot=root.createDiv({cls:"bs-nav-footer"});foot.createSpan({text:items.length+" / "+all.length+" 篇"});button(foot,"文件列表 ↗",()=>this.plugin.showFiles(),"bs-link");
    if(focused){search.focus();search.setSelectionRange(pos,pos);}
  }
}
class Studio extends ItemView {
  constructor(leaf,plugin){super(leaf);this.plugin=plugin;}
  getViewType(){return STUDIO;}getDisplayText(){return "写作工作台";}getIcon(){return "panels-top-left";}
  getState(){return {path:this.plugin.currentPath};}
  async setState(state,result){if(isArticle(state?.path)&&this.app.vault.getAbstractFileByPath(state.path))this.plugin.currentPath=state.path;await super.setState(state,result);this.render();}
  async onOpen(){this.contentEl.addClass("bs-panel","bs-studio");this.render();}
  render(){
    if(!this.contentEl.isConnected)return;
    const container=this.contentEl;container.empty();const root=container.createDiv({cls:"bs-studio-workspace"});header(root,"writing studio");
    const article=this.plugin.article(),info=section(root,"Article");
    if(article){info.createDiv({cls:"bs-current-title",text:article.title});info.createDiv({cls:"bs-path",text:article.path});const tags=info.createDiv({cls:"bs-badges"});const categoryTag=tags.createSpan({text:article.category==="draft"?"Draft":article.category==="thought"?"Thought":"Note"});if(article.category==="draft"){categoryTag.addClass("is-draft");setTooltip(categoryTag,"草稿：只在本地预览，不参与线上构建；通过编辑图标更改发布状态。");}tags.createSpan({text:article.meta.translate===false?"Chinese only":"Translation on"});iconAction(info,"pencil","Edit","编辑文章信息",()=>this.plugin.editMetadata());}
    else info.createDiv({cls:"bs-empty",text:"Open a note or thought to begin."});
    const snippets=section(root,"Insert"),grid=snippets.createDiv({cls:"bs-snippet-grid"});
    for(const [key,description] of Object.entries(SNIPPETS)){const [glyph,label]=SNIPPET_UI[key];iconAction(grid,glyph,label,description,()=>this.plugin.insertSnippet(key),"bs-snippet").disabled=!article;}
    iconAction(grid,"image-plus","Image","插入文章图片并自动归档",()=>this.plugin.chooseArticleImages(),"bs-snippet").disabled=!article;
    iconAction(grid,"link","Album Link","插入相册链接",()=>this.plugin.insertAlbumLink(),"bs-snippet").disabled=!article;
    const content=section(root,"Library"),editors=content.createDiv({cls:"bs-editor-shortcuts"});iconAction(editors,"images","Albums","相册编辑器",()=>this.plugin.openContent(GALLERY));iconAction(editors,"compass","Links","导航编辑器",()=>this.plugin.openContent(LINKS));
    const preview=section(root,"Preview"),state=this.plugin.backend?.state||"stopped",labels={stopped:"Not running",starting:"Starting…",running:"Running",error:"Failed"};preview.createDiv({cls:"bs-service-state "+state,text:labels[state]});
    const actions=preview.createDiv({cls:"bs-preview-row"});iconAction(actions,"monitor-play","Open Preview","预览当前文章",()=>this.plugin.previewArticle(),"is-primary").disabled=!article||state==="starting";
    iconAction(actions,"ellipsis","More","预览服务选项",event=>this.plugin.previewMenu(event));
    const prep=section(root,"Prepare"),prepGrid=prep.createDiv({cls:"bs-preparation-grid"}),runner=this.plugin.preparation,available=runner?.available()||{},busy=!!runner?.busy;
    for(const [key,step] of Object.entries(STEPS)){const [glyph,label]=PREPARATION_UI[key],description=available[key]?step.label+(key==='images'?'，原图先备份到本机':''):'暂不可用：项目缺少 '+step.file;iconAction(prepGrid,glyph,label,description,()=>this.plugin.runPreparation(key)).disabled=busy||!available[key];}
    iconAction(prep,"play","Run All","一键准备：自动翻译 → 字体更新 → 图片压缩",()=>this.plugin.runPreparation('all'),"is-primary bs-preparation-all").disabled=busy||Object.keys(STEPS).some(k=>!available[k]);
    const status=runner?.status||{},labelsPrep={idle:"",running:(status.index||0)+"/"+status.total+" · "+(PREPARATION_UI[status.step]?.[1]||"Preparing")+(status.stepStartedAt?" · "+Math.floor((Date.now()-status.stepStartedAt)/1000)+"s":""),done:"Done",cancelled:"Stopped",error:"Failed · "+(PREPARATION_UI[status.step]?.[1]||"")};
    if(status.state&&status.state!=='idle'){const line=prep.createDiv({cls:"bs-preparation-state"});line.createSpan({cls:"bs-preparation-label",text:labelsPrep[status.state],attr:{"aria-live":"polite"}});iconAction(line,"scroll-text","Logs","查看运行日志",()=>this.plugin.openLogs());if(busy)iconAction(line,"square","Stop","停止当前准备任务",()=>runner.cancel());}
    if(!Object.values(available).every(Boolean))prep.createDiv({cls:"bs-hint",text:"Project tools unavailable. Hover for details."});
    const shortcuts=root.createDiv({cls:"bs-workspace-shortcuts",attr:{"aria-label":"Workspace shortcuts"}});
    for(const [label,glyph,description,action] of [["Git","git-branch","打开版本管理",()=>this.plugin.openGit()],["Terminal","terminal","打开博客终端",()=>this.plugin.openTerminal()],["Notes","notebook","打开本地笔记库",()=>this.plugin.openNotes()]])iconAction(shortcuts,glyph,label,description,action,"bs-shortcut");
    if(this.plugin.error){const error=root.createDiv({cls:"bs-error",text:"Workspace unavailable. Hover for details."});setTooltip(error,this.plugin.error);}

  }
}
class LogView extends ItemView {
  constructor(leaf,plugin){super(leaf);this.plugin=plugin;}
  getViewType(){return LOG;}getDisplayText(){return "博客运行日志";}getIcon(){return "scroll-text";}
  async onOpen(){this.contentEl.addClass("bs-panel","bs-log");this.render();}
  render(){if(!this.contentEl.isConnected)return;this.contentEl.empty();const actions=this.contentEl.createDiv({cls:"bs-action-row"});button(actions,"清空日志",()=>{if(this.plugin.backend)this.plugin.backend.logs=[];this.render();});this.contentEl.createEl("pre",{cls:"bs-log-text",text:this.plugin.backend?.logs.join("\n")||"尚无运行日志。"});}
}
function graphGlyph(parent,text){
  const ns="http://www.w3.org/2000/svg",svg=document.createElementNS(ns,"svg");svg.setAttribute("width",String(Math.max(14,text.length*7)));svg.setAttribute("height","24");svg.setAttribute("aria-label",text);svg.classList.add("bs-graph-svg");
  const edge=(x1,y1,x2,y2)=>{const el=document.createElementNS(ns,"line");for(const [k,v] of Object.entries({x1,y1,x2,y2}))el.setAttribute(k,String(v));el.setAttribute("stroke","currentColor");el.setAttribute("stroke-width","1.5");svg.appendChild(el);};
  [...text].forEach((ch,i)=>{const x=i*7+7;if(ch==='|'||ch==='*')edge(x,0,x,24);if(ch==='/')edge(x+7,0,x-7,24);if(ch==='\\')edge(x-7,0,x+7,24);if(ch==='_'||ch==='-')edge(x-7,12,x+7,12);if(ch==='*'){const dot=document.createElementNS(ns,"circle");dot.setAttribute("cx",String(x));dot.setAttribute("cy","12");dot.setAttribute("r","3");dot.setAttribute("fill","currentColor");svg.appendChild(dot);}});parent.appendChild(svg);
}
class GitGraph extends ItemView {
  constructor(leaf,plugin){super(leaf);this.plugin=plugin;this.limit=80;this.lines=[];this.loading=false;}
  getViewType(){return GRAPH;}getDisplayText(){return "Git 历史";}getIcon(){return "git-branch";}
  async onOpen(){this.contentEl.addClass("bs-panel","bs-history");await this.load();}
  async load(){if(this.loading||!this.plugin.backend)return;this.loading=true;try{this.raw=await this.plugin.backend.gitHistory(this.limit);this.error=null;}catch(error){this.raw="";this.error="尚无提交历史，或仓库暂不可用。";}finally{this.loading=false;this.render();}}
  render(){if(!this.contentEl.isConnected)return;const root=this.contentEl;root.empty();const head=root.createDiv({cls:"bs-history-head"});head.createSpan({text:"Git 历史",cls:"bs-section-title"});button(head,"刷新",()=>this.load(),"bs-link");
    const list=root.createDiv({cls:"bs-history-list"});
    for(const line of (this.raw||"").split("\n")){if(!line)continue;const split=line.indexOf("\x1e"),graph=split<0?line:line.slice(0,split);if(split<0){graphGlyph(list.createDiv({cls:"bs-graph-only"}),graph);continue;}const [short,hash,refs,subject,date]=line.slice(split+1).split("\x1f");const row=button(list,"",()=>this.showCommit(hash),"bs-commit",short+" · "+date+" · "+subject);graphGlyph(row.createSpan({cls:"bs-graph-lines"}),graph);const body=row.createSpan({cls:"bs-commit-body"});const title=body.createSpan({cls:"bs-commit-title",text:subject||short});if(refs?.trim())body.createSpan({cls:"bs-commit-refs",text:refs.trim().replace(/^\(|\)$/g,"")});body.createSpan({cls:"bs-commit-meta",text:short+" · "+date});}
    if(!this.raw)list.createDiv({cls:"bs-empty",text:this.error||"尚无提交记录。"});if(this.limit<1000)button(root,"显示更多",()=>{this.limit+=80;return this.load();},"bs-link");
  }
  async showCommit(hash){const text=await this.plugin.backend.gitCommit(hash);new FormModal(this.app,"提交详情",root=>root.createEl("pre",{cls:"bs-log-text",text})).open();}
}
class StudioSettings extends PluginSettingTab {
  constructor(app,plugin){super(app,plugin);this.plugin=plugin;}
  display(){this.containerEl.empty();this.containerEl.createEl("h2",{text:"博客写作工作台"});
    new Setting(this.containerEl).setName("Node 可执行文件").setDesc("留空自动查找 Node.js 22+。修改后重启预览服务。").addText(t=>t.setValue(this.plugin.settings.nodePath).onChange(async v=>{this.plugin.settings.nodePath=v.trim();await this.plugin.saveSettings();this.plugin.backend.node=null;}));
    new Setting(this.containerEl).setName("预览起始端口").setDesc("端口被占用时自动选择后续空闲端口。").addText(t=>t.setValue(String(this.plugin.settings.previewPort)).onChange(async v=>{const n=Number(v);if(Number.isInteger(n)&&n>=1024&&n<65000){this.plugin.settings.previewPort=n;await this.plugin.saveSettings();}}));
    new Setting(this.containerEl).setName("本地笔记库名称").setDesc("用于返回 Notes 的入口，需要已在 Obsidian 中注册。").addText(t=>t.setValue(this.plugin.settings.notesVault).onChange(async v=>{this.plugin.settings.notesVault=v;await this.plugin.saveSettings();}));
    new Setting(this.containerEl).setName("打开博客库时恢复工作台").addToggle(t=>t.setValue(this.plugin.settings.openOnStartup).onChange(async v=>{this.plugin.settings.openOnStartup=v;await this.plugin.saveSettings();}));
  }
}
class BlogStudio extends Plugin {
  async onload(){
    this.unloaded=false;this.settings={...DEFAULTS,...(await this.loadData()||{})};this.currentPath=null;this.previewLeaf=null;this.error=null;
    this.registerView(NAV,leaf=>new Navigation(leaf,this));this.registerView(STUDIO,leaf=>new Studio(leaf,this));this.registerView(LOG,leaf=>new LogView(leaf,this));this.registerView(GRAPH,leaf=>new GitGraph(leaf,this));this.registerView(GALLERY,leaf=>new GalleryEditor(leaf,this));this.registerView(LINKS,leaf=>new LinksEditor(leaf,this));this.addSettingTab(new StudioSettings(this.app,this));
    this.registerObsidianProtocolHandler("blog-studio",()=>{void this.openStudio().catch(error=>new Notice(error.message));});
    try{this.backend=new Backend(this.app.vault.adapter.getBasePath(),path.join(this.app.vault.adapter.getBasePath(),this.manifest.dir),this.settings,()=>this.scheduleRefresh());this.content=new ContentStore(this.backend.context.hexoRoot,{parse:parseYaml,stringify:stringifyYaml});this.preparation=new Preparation(this.backend);}catch(error){this.error=error.message;}
    const commands=[['open-workspace','打开博客写作工作台',()=>this.openStudio()],['new-post','新建博客笔记',()=>this.newArticle('post')],['new-thought','新建博客随想',()=>this.newArticle('thought')],['preview-current','预览当前文章',()=>this.previewArticle()],['preview-external','在浏览器预览当前文章',()=>this.previewArticle(true)],['start-preview','启动 Hexo 预览',()=>this.startPreview()],['stop-preview','停止 Hexo 预览',()=>this.backend?.stop()],['open-git','打开博客 Git 面板',()=>this.openGit()],['open-terminal','打开博客终端',()=>this.openTerminal()],['edit-metadata','编辑当前文章信息',()=>this.editMetadata()],['open-gallery','打开相册编辑器',()=>this.openContent(GALLERY)],['open-links','打开链接导航编辑器',()=>this.openContent(LINKS)],['insert-images','插入文章图片',()=>this.chooseArticleImages()],['insert-album','插入相册链接',()=>this.insertAlbumLink()]];
    for(const [key,step] of Object.entries(STEPS))commands.push(['prepare-'+key,step.label,()=>this.runPreparation(key)]);commands.push(['prepare-all','一键上线准备',()=>this.runPreparation('all')]);
    for(const [id,name,action] of commands)this.addCommand({id,name,callback:()=>Promise.resolve().then(action).catch(e=>new Notice(e.message))});
    for(const [key,label] of Object.entries(SNIPPETS))this.addCommand({id:'insert-'+key,name:'插入'+label,editorCallback:()=>this.insertSnippet(key)});
    this.registerEvent(this.app.workspace.on('file-open',file=>{
      if(file&&isArticle(file.path)){this.currentPath=file.path;this.scheduleRefresh();}
      if(file?.path===this.settings.entryFile&&!this.opening){void this.openStudio().catch(e=>new Notice(e.message));}
    }));
    for(const event of ['create','modify','delete','rename'])this.registerEvent(this.app.vault.on(event,()=>this.scheduleRefresh()));
    this.registerEvent(this.app.metadataCache.on('changed',()=>this.scheduleRefresh()));
    this.registerEvent(this.app.vault.on('rename',(file,oldPath)=>{if(this.currentPath===oldPath)this.currentPath=file.path;this.scheduleRefresh();}));
    this.registerEvent(this.app.vault.on('delete',file=>{if(this.currentPath===file.path)this.currentPath=null;this.scheduleRefresh();}));
    this.registerEvent(this.app.workspace.on('active-leaf-change',()=>this.syncGitHistoryVisibility()));
    this.registerEvent(this.app.workspace.on('layout-change',()=>this.syncGitHistoryVisibility()));
    this.registerEvent(this.app.workspace.on('editor-paste',(event,editor,view)=>this.handleEditorImages(event,editor,view)));
    this.registerEvent(this.app.workspace.on('editor-drop',(event,editor,view)=>this.handleEditorImages(event,editor,view)));
    this.registerInterval(window.setInterval(()=>{if(this.app.workspace.getLeavesOfType(GRAPH).length)void this.refreshGit();},5000));
    this.app.workspace.onLayoutReady(()=>{const file=this.app.workspace.getActiveFile();if(file&&isArticle(file.path))this.currentPath=file.path;if(this.settings.openOnStartup)void this.openStudio().catch(e=>new Notice(e.message));else this.scheduleRefresh();});
    if(this.backend)void this.backend.initialize().then(()=>this.refreshGit()).catch(error=>{this.error=error.message;this.scheduleRefresh();});
  }
  onunload(){this.unloaded=true;window.clearTimeout(this.refreshTimer);this.preparation?.dispose();this.backend?.stop();for(const type of [NAV,STUDIO,LOG,GRAPH,GALLERY,LINKS])for(const leaf of this.app.workspace.getLeavesOfType(type))leaf.detach();}
  async saveSettings(){await this.saveData(this.settings);if(this.backend)this.backend.settings=this.settings;}
  scheduleRefresh(){if(this.unloaded)return;window.clearTimeout(this.refreshTimer);this.refreshTimer=window.setTimeout(()=>this.refresh(),180);}
  refresh(){for(const type of [NAV,STUDIO,LOG,GRAPH]){const leaves=this.app.workspace.getLeavesOfType(type),own=leaves.filter(l=>l.view.plugin===this);for(const leaf of leaves){if(leaf.view.plugin!==this||([NAV,STUDIO].includes(type)&&leaf!==own[0]))leaf.detach();else leaf.view.render();}}}
  async refreshGit(){if(!this.backend||this.gitRefreshing)return;this.gitRefreshing=true;try{const before=this.gitStatus,info=await this.backend.gitInfo(),git=this.app.plugins.plugins['obsidian-git'];if(git?.gitReady){await git.refresh?.();if(Array.isArray(git.cachedStatus?.all))info.changes=new Set(git.cachedStatus.all.map(f=>f.path)).size;}this.gitStatus=info;if(!before||before.head!==info.head||before.branch!==info.branch)for(const leaf of this.app.workspace.getLeavesOfType(GRAPH))void leaf.view.load();this.scheduleRefresh();}finally{this.gitRefreshing=false;}}
  articles(){return this.app.vault.getMarkdownFiles().filter(file=>isArticle(file.path)).map(file=>{const meta=this.app.metadataCache.getFileCache(file)?.frontmatter||{};return {file,path:file.path,title:String(meta.title||file.basename),category:category(file.path,meta),meta,mtime:file.stat.mtime};});}
  article(){return this.articles().find(e=>e.path===this.currentPath)||null;}
  editor(){const active=this.app.workspace.getActiveViewOfType(MarkdownView);if(active&&isArticle(active.file?.path)){this.currentPath=active.file.path;return active;}return this.app.workspace.getLeavesOfType('markdown').map(l=>l.view).find(v=>v.file?.path===this.currentPath)||null;}
  editorLeaf(){return this.editor()?.leaf||this.app.workspace.getLeavesOfType('markdown').find(l=>l.getRoot()===this.app.workspace.rootSplit);}
  async ensureSide(type,side){let leaf=this.app.workspace.getLeavesOfType(type)[0];if(!leaf){const base=side==='left'?this.app.workspace.getLeftLeaf(false):this.app.workspace.getRightLeaf(false);leaf=base.getViewState().type==='empty'?base:this.app.workspace.createLeafInParent(base.parent,base.parent.children.length);await leaf.setViewState({type,state:{},active:true});}for(const extra of this.app.workspace.getLeavesOfType(type))if(extra!==leaf)extra.detach();await this.app.workspace.revealLeaf(leaf);return leaf;}
  cleanupSidebarTabs(){const workspace=this.app.workspace;for(const leaf of workspace.getLeavesOfType('empty'))if(leaf.getRoot()===workspace.leftSplit||leaf.getRoot()===workspace.rightSplit)leaf.detach();}
  async ensureGitHistory(gitLeaf){let leaf=this.app.workspace.getLeavesOfType(GRAPH)[0];if(!leaf){leaf=this.app.workspace.createLeafBySplit(gitLeaf,'horizontal',false);await leaf.setViewState({type:GRAPH,state:{},active:false});}await leaf.view.load();this.syncGitHistoryVisibility();return leaf;}
  async openStudio(){if(this.unloaded||this.opening)return;this.opening=true;try{
    if(!this.backend)throw new Error(this.error||'博客项目未就绪。');
    const index=this.app.workspace.getLeavesOfType('markdown').filter(l=>l.view.file?.path===this.settings.entryFile);
    await this.ensureSide(NAV,'left');const studioLeaf=await this.ensureSide(STUDIO,'right');for(const leaf of this.app.workspace.getLeavesOfType(GRAPH))leaf.detach();this.cleanupSidebarTabs();if(studioLeaf)await this.app.workspace.revealLeaf(studioLeaf);this.app.workspace.leftSplit.expand();this.app.workspace.rightSplit.expand();
    const candidates=this.app.workspace.getLeavesOfType('markdown').filter(l=>l.getRoot()===this.app.workspace.rootSplit&&isArticle(l.view.file?.path));const articleLeaf=candidates.find(l=>l.view.file?.path===this.currentPath)||candidates[0];if(articleLeaf)this.app.workspace.setActiveLeaf(articleLeaf,{focus:true});else{const recent=this.article()||this.articles().sort((a,b)=>b.mtime-a.mtime)[0];if(recent)await this.openArticle(recent.path);else{const leaf=this.app.workspace.getLeaf('tab');await leaf.setViewState({type:'empty'});}}
    for(const leaf of index)if(leaf!==this.editorLeaf())leaf.detach();
    this.app.workspace.requestSaveLayout();this.scheduleRefresh();
  }finally{this.opening=false;}}
  async openArticle(filePath){const file=this.app.vault.getAbstractFileByPath(filePath);if(!(file instanceof TFile))throw new Error('文章不存在。');let leaf=this.app.workspace.getLeavesOfType('markdown').find(l=>l.view.file===file)||this.editorLeaf()||this.app.workspace.getLeaf('tab');await leaf.openFile(file,{active:true});this.currentPath=file.path;this.app.workspace.setActiveLeaf(leaf,{focus:true});this.scheduleRefresh();}
  async showFiles(){let leaf=this.app.workspace.getLeavesOfType('file-explorer')[0];if(!leaf){const base=this.app.workspace.getLeftLeaf(false);leaf=this.app.workspace.createLeafInParent(base.parent,0);await leaf.setViewState({type:'file-explorer',active:true});}await this.app.workspace.revealLeaf(leaf);}
  bindFileMenu(el,file){el.addEventListener('contextmenu',event=>{event.preventDefault();event.stopPropagation();if(this.app.vault.getAbstractFileByPath(file.path)!==file)return;const menu=new Menu();menu.addItem(item=>item.setTitle('重命名…').setIcon('pencil').onClick(()=>this.app.fileManager.promptForFileRename(file)));menu.addItem(item=>item.setTitle('删除').setIcon('trash-2').onClick(()=>this.app.fileManager.promptForDeletion(file)));this.app.workspace.trigger('file-menu',menu,file,'file-explorer-context-menu',null);menu.showAtMouseEvent(event);});}
  newArticle(type='post'){
    if(!this.backend)throw new Error(this.error||'博客项目未就绪。');
    new FormModal(this.app,type==='thought'?'新建随想':'新建笔记',(root,modal)=>{
      const model={title:'',type,status:'draft',kind:'guide',tags:[],translate:true,date:window.moment().format('YYYY-MM-DD HH:mm:ss')};
      new Setting(root).setName('标题').addText(t=>{t.inputEl.focus();t.onChange(v=>model.title=v.trim());});
      new Setting(root).setName('发布状态').setDesc('草稿不会上线；正式文章会在下一次提交推送和部署后上线。').addDropdown(d=>d.addOptions({draft:'草稿（仅本机预览）',published:'正式文章（推送后上线）'}).setValue('draft').onChange(v=>model.status=v));
      if(type==='post'){new Setting(root).setName('分类').addDropdown(d=>d.addOptions(KINDS).setValue(model.kind).onChange(v=>model.kind=v));new Setting(root).setName('标签').setDesc('用逗号分隔').addText(t=>t.onChange(v=>model.tags=v.split(/[,，]/).map(x=>x.trim()).filter(Boolean)));}
      new Setting(root).setName('允许翻译').setDesc('关闭后文章只保留中文。').addToggle(t=>t.setValue(true).onChange(v=>model.translate=v));
      const actions=root.createDiv({cls:'bs-modal-actions'});button(actions,'创建并开始写作',async()=>{if(modal.saving)return;modal.saving=true;try{const file=await this.createArticle(model);modal.close();await this.openArticle(file.path);}finally{modal.saving=false;}},'bs-button is-primary');
    }).open();
  }
  async createArticle(model){
    const name=filename(model.title),folder=model.status==='published'?'_posts':'_drafts',target=folder+'/'+name;
    if(this.app.vault.getAbstractFileByPath(target))throw new Error('同名文件已存在，请修改标题。');
    if(!this.app.vault.getAbstractFileByPath(folder))await this.app.vault.createFolder(folder);
    const content=renderScaffold(this.backend.readScaffold(model.type),model,{parse:parseYaml,stringify:stringifyYaml});
    return this.app.vault.create(target,content);
  }
  publicationTarget(file,status){
    if(!(file instanceof TFile)||this.app.vault.getAbstractFileByPath(file.path)!==file)throw Error('文章已删除或移动，请重新打开。');
    const target=publicationPath(file.path,status),existing=this.app.vault.getAbstractFileByPath(target);
    if(existing&&existing!==file)throw Error('目标目录已有同名文章，已停止，未覆盖任何文件。');
    if(target!==file.path&&this.preparation?.busy)throw Error('上线准备正在运行，请完成或停止后再修改发布状态。');return target;
  }
  async setPublicationStatus(file,status){
    const target=this.publicationTarget(file,status);if(target===file.path)return file;
    let folder='';for(const part of target.split('/').slice(0,-1)){folder+=(folder?'/':'')+part;const found=this.app.vault.getAbstractFileByPath(folder);if(!found)await this.app.vault.createFolder(folder);else if(!(found instanceof TFolder))throw Error('文章目标目录被同名文件占用。');}
    this.publicationTarget(file,status);await this.app.fileManager.renameFile(file,target);this.currentPath=file.path;this.app.workspace.requestSaveLayout();this.scheduleRefresh();return file;
  }
  editMetadata(){const article=this.article();if(!article)throw new Error('请先打开一篇文章。');const type=article.meta.section==='thoughts'?'thought':'post';
    new FormModal(this.app,'编辑文章信息',(root,modal)=>{const model={status:article.path.startsWith('_drafts/')?'draft':'published',title:article.title,date:window.moment(article.meta.date).isValid()?window.moment(article.meta.date).format('YYYY-MM-DD HH:mm:ss'):window.moment().format('YYYY-MM-DD HH:mm:ss'),kind:article.meta.kind||'guide',tags:Array.isArray(article.meta.tags)?article.meta.tags.join(', '):String(article.meta.tags||''),translate:article.meta.translate!==false};
      new Setting(root).setName('发布状态').setDesc('草稿只在本地预览；正式文章在下一次提交推送和部署后上线，不会自动 commit 或 push。').addDropdown(d=>d.addOptions({draft:'草稿（仅本机预览）',published:'正式文章（推送后上线）'}).setValue(model.status).onChange(v=>model.status=v));
      new Setting(root).setName('标题').addText(t=>t.setValue(model.title).onChange(v=>model.title=v));new Setting(root).setName('日期').setDesc('YYYY-MM-DD HH:mm:ss').addText(t=>t.setValue(model.date).onChange(v=>model.date=v));
      if(type==='post'){new Setting(root).setName('分类').addDropdown(d=>d.addOptions(KINDS).setValue(model.kind).onChange(v=>model.kind=v));new Setting(root).setName('标签').addText(t=>t.setValue(model.tags).onChange(v=>model.tags=v));}
      new Setting(root).setName('允许翻译').addToggle(t=>t.setValue(model.translate).onChange(v=>model.translate=v));button(root,'保存',async()=>{if(modal.saving)return;if(!model.title.trim()||!window.moment(model.date,'YYYY-MM-DD HH:mm:ss',true).isValid())throw new Error('请填写标题及有效日期。');this.publicationTarget(article.file,model.status);modal.saving=true;try{await this.app.fileManager.processFrontMatter(article.file,meta=>{meta.title=model.title.trim();meta.date=model.date;if(type==='post'){meta.kind=model.kind;meta.tags=model.tags.split(/[,，]/).map(x=>x.trim()).filter(Boolean);}if(model.translate)delete meta.translate;else meta.translate=false;});await this.setPublicationStatus(article.file,model.status);modal.close();this.scheduleRefresh();if(model.status==='published'&&article.path.startsWith('_drafts/'))new Notice('已转为正式文章；提交并推送后才会在线上显示。');}finally{modal.saving=false;}},'bs-button is-primary');
    }).open();
  }
  insertSnippet(kind){const view=this.editor();if(!view)throw new Error('请先打开一篇博客文章。');const editor=view.editor,from=editor.getCursor('from'),to=editor.getCursor('to'),selection=editor.getSelection(),source=editor.getValue();
    new FormModal(this.app,'插入'+SNIPPETS[kind],(root,modal)=>{const options={title:'',level:'info',height:460,widget:this.backend.widgets()[0]||''};
      if(kind!=='note'&&kind!=='label')new Setting(root).setName(kind==='widget'?'小部件标题':'出处 / 标题（可选）').addText(t=>t.onChange(v=>options.title=v));
      if(['note','fold','label'].includes(kind))new Setting(root).setName('样式').addDropdown(d=>d.addOptions({info:'信息',success:'成功',warning:'提醒',danger:'警示',primary:'强调',default:'默认'}).setValue('info').onChange(v=>options.level=v));
      if(kind==='widget'){const widgets=this.backend.widgets();if(!widgets.length)root.createDiv({cls:'bs-empty',text:'source/_widgets 下还没有 HTML 小部件。'});new Setting(root).setName('小部件').addDropdown(d=>d.addOptions(Object.fromEntries(widgets.map(x=>[x,x]))).onChange(v=>options.widget=v));new Setting(root).setName('高度').addText(t=>t.setValue('460').onChange(v=>options.height=v));}
      root.createDiv({cls:'bs-hint',text:selection?'已选中文字将保留为块正文。':'插入后光标会放在块内。'});
      button(root,'插入',()=>{if(editor.getValue()!==source)throw new Error('文章在对话框打开后有变化，请重新选择并插入。');const data=snippet(kind,selection,options),offset=editor.posToOffset(from);editor.replaceRange(data.text,from,to);editor.setCursor(editor.offsetToPos(offset+data.cursor));modal.close();this.app.workspace.setActiveLeaf(view.leaf,{focus:true});editor.focus();},'bs-button is-primary');
    }).open();
  }
  async runPreparation(kind){if(!this.preparation)throw Error('博客项目未就绪。');if(this.preparation.busy)throw Error('已有上线准备任务正在运行。');for(const leaf of this.app.workspace.getLeavesOfType('markdown'))if(isArticle(leaf.view.file?.path))await leaf.view.save();const state=await this.preparation.run(kind);if(state.state==='done')new Notice(kind==='all'?'三项上线准备已完成。':STEPS[kind].label+'已完成。');}
  async startPreview(restart=false){if(!this.backend)throw new Error(this.error||'博客项目未就绪。');if(restart)this.backend.stop();try{await this.backend.start();this.error=null;}catch(error){this.error=error.message;await this.openLogs();throw error;}finally{this.scheduleRefresh();}}
  async previewArticle(external=false){const article=this.article();if(!article)throw new Error('请先打开一篇文章。');await this.startPreview();const data=await this.backend.manifest(),route=data.routes.find(p=>p.source.replace(/\\/g,'/')===article.path);if(!route)throw new Error('文章尚未进入 Hexo 路由，请稍候重试，或查看日志中的格式错误。');const base=this.backend.server.url+'/'+String(data.root||'/').replace(/^\/+/,''),url=routeURL(base,route.path);if(external){await require('electron').shell.openExternal(url);return url;}
    let leaf=this.previewLeaf||this.app.workspace.getLeavesOfType('webviewer').find(l=>String(l.view.getState()?.title||'').endsWith(' · 预览'));if(!leaf||!this.app.workspace.getLeafById(leaf.id)){const editor=this.editorLeaf();leaf=editor?this.app.workspace.createLeafBySplit(editor,'vertical',false):this.app.workspace.getLeaf('tab');this.previewLeaf=leaf;}
    await leaf.setViewState({type:'webviewer',state:{url,title:article.title+' · 预览',mode:'webview'},active:true});this.app.workspace.setActiveLeaf(leaf,{focus:true});return url;
  }
  async openLogs(){let leaf=this.app.workspace.getLeavesOfType(LOG)[0];if(!leaf){const editor=this.editorLeaf();leaf=editor?this.app.workspace.createLeafBySplit(editor,'horizontal',false):this.app.workspace.getLeaf('tab');await leaf.setViewState({type:LOG,state:{},active:true});}await this.app.workspace.revealLeaf(leaf);this.refresh();}
  syncGitHistoryVisibility(){const workspace=this.app.workspace,git=workspace.getLeavesOfType('git-view')[0];const shown=!!git?.tabHeaderEl?.classList.contains('is-active');for(const leaf of workspace.getLeavesOfType(GRAPH)){const parent=leaf.parent?.containerEl;if(parent&&leaf.parent.children.length===1){parent.classList.add('bs-git-only-history');parent.classList.toggle('bs-history-hidden',!shown);}}}
  async openGit(){if(!this.app.plugins.plugins['obsidian-git'])throw new Error('请启用 Obsidian Git 插件。');for(const id of ['obsidian-git:open-git-view','obsidian-git:open-source-control-view'])if(this.app.commands.executeCommandById(id)){await new Promise(resolve=>window.setTimeout(resolve,150));const gitLeaf=this.app.workspace.getLeavesOfType('git-view')[0];if(gitLeaf){await this.app.workspace.revealLeaf(gitLeaf);await this.ensureGitHistory(gitLeaf);}this.cleanupSidebarTabs();this.syncGitHistoryVisibility();return;}throw new Error('当前 Git 插件命令不可用，请从命令面板打开 Git 视图。');}
  async openContent(type){if(!this.content)throw Error('博客数据未就绪。');let leaf=this.app.workspace.getLeavesOfType(type)[0];if(!leaf){leaf=this.app.workspace.getLeaf('tab');await leaf.setViewState({type,state:{},active:true});}await this.app.workspace.revealLeaf(leaf);this.app.workspace.setActiveLeaf(leaf,{focus:true});return leaf;}
  previewMenu(event){const menu=new Menu(),running=this.backend?.state==='running';for(const [text,action] of [['浏览器预览当前文章',()=>this.previewArticle(true)],[running?'重启服务':'启动服务',()=>this.startPreview(running)],...(running?[['停止服务',()=>this.backend.stop()]]:[]),['查看日志',()=>this.openLogs()]])menu.addItem(i=>i.setTitle(text).onClick(()=>Promise.resolve().then(action).catch(e=>new Notice(e.message))));menu.showAtMouseEvent(event);}
  async previewPage(route){await this.startPreview(true);const manifest=await this.backend.manifest(),base=this.backend.server.url+'/'+String(manifest.root||'/').replace(/^\/+/,''),url=routeURL(base,route);let leaf=this.contentPreviewLeaf;if(!leaf||!this.app.workspace.getLeafById(leaf.id)){leaf=this.app.workspace.getLeaf('tab');this.contentPreviewLeaf=leaf;}await leaf.setViewState({type:'webviewer',state:{url,title:'内容预览',mode:'webview'},active:true});await this.app.workspace.revealLeaf(leaf);return url;}
  chooseArticleImages(){const view=this.editor();if(!view)throw Error('请先打开一篇文章。');const input=document.createElement('input');input.type='file';input.accept='image/jpeg,image/png,image/webp,image/gif,image/avif,image/bmp,image/svg+xml';input.multiple=true;input.addEventListener('change',()=>{void this.insertArticleImages([...input.files],view.editor,view).catch(e=>new Notice(e.message));},{once:true});input.click();}
  handleEditorImages(event,editor,view){if(event.defaultPrevented||!isArticle(view?.file?.path))return;const files=[...(event.clipboardData?.files||event.dataTransfer?.files||[])];if(!files.length||files.some(f=>!/^image\//.test(f.type)&&!(/\.(png|jpe?g|gif|webp|avif|bmp|svg)$/i.test(f.name))))return;event.preventDefault();if(event.type==='drop'&&typeof editor.posAtMouse==='function'){const pos=editor.posAtMouse(event);if(pos)editor.setCursor(pos);}void this.insertArticleImages(files,editor,view).catch(e=>new Notice(e.message));}
  async insertArticleImages(files,editor,view){if(!files.length)return;const filePath=view.file?.path;if(!isArticle(filePath))throw Error('请先打开一篇文章。');const before=editor.getValue(),from=editor.getCursor('from'),to=editor.getCursor('to');const imported=await this.content.importImages(files,this.content.articleFolder(filePath));const text=imported.map(imageMarkdown).join('\n');if(view.file?.path!==filePath||editor.getValue()!==before){await navigator.clipboard.writeText(text);new Notice('图片已归档，文章内容发生变化；图片链接已复制，请在合适位置粘贴。');return;}editor.replaceRange(text,from,to);editor.setCursor(editor.offsetToPos(editor.posToOffset(from)+text.length));editor.focus();new Notice('已按文章归档 '+imported.length+' 张图片。');}
  insertAlbumLink(){const view=this.editor();if(!view)throw Error('请先打开一篇文章。');const snapshot=this.content.gallery(),albums=snapshot.data.albums.filter(a=>a.id||a.cover);if(!albums.length)throw Error('请先创建并保存一个有照片的相册。');const source=view.editor.getValue(),from=view.editor.getCursor('from'),to=view.editor.getCursor('to');new FormModal(this.app,'插入相册链接',(root,modal)=>{let selected=0;new Setting(root).setName('相册').addDropdown(d=>d.addOptions(Object.fromEntries(albums.map((a,i)=>[i,a.name]))).onChange(v=>selected=Number(v)));button(root,'插入',()=>{if(view.editor.getValue()!==source)throw Error('文章已变化，请重新插入。');const album=albums[selected],label=String(album.name).replace(/[\[\]\\\r\n]/g,''),text='['+label+']('+this.content.albumLink(album)+')';view.editor.replaceRange(text,from,to);modal.close();view.editor.focus();},'bs-button is-primary');}).open();}
  async openTerminal(){
    if(!this.app.plugins.plugins['terminal'])throw new Error('请启用 Terminal 插件。');
    const editor=this.editorLeaf();if(editor)this.app.workspace.setActiveLeaf(editor,{focus:true});
    if(this.terminalCommand&&this.app.commands.executeCommandById(this.terminalCommand))return;
    const entries=Object.values(this.app.commands.commands).filter(c=>c.id.startsWith('terminal:'));
    const command=entries.find(c=>/open.*(?:integrated|default).*root/i.test(c.id))||entries.find(c=>/root.*(?:integrated|default)/i.test(c.id))||entries.find(c=>/open.*terminal/i.test(c.id));
    if(command){this.terminalCommand=command.id;this.app.commands.executeCommandById(command.id);return;}throw new Error('终端尚未就绪，请从命令面板搜索 Terminal。');
  }
  async openNotes(){if(!this.settings.notesVault.trim())throw new Error('请在设置中填写本地笔记库名称。');await require('electron').shell.openExternal('obsidian://open?vault='+encodeURIComponent(this.settings.notesVault));}
}
module.exports=BlogStudio;
