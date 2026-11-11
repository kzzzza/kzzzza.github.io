"use strict";
const { Plugin, ItemView, Modal, Notice, TFile, setIcon, htmlToMarkdown } = require("obsidian");
const { webURL, key, filename, mergeArticles, exportOPML, inertMarkdown } = require("./core");
const { parseFeed, importOPML, safeArticle, fullText } = require("./feed");
const { download } = require("./network");
const VIEW = "amber-rss-reader";
function action(parent, icon, label, fn) {
  const b = parent.createEl("button", { cls:"ar-icon", attr:{type:"button", title:label, "aria-label":label} }); setIcon(b,icon);
  b.addEventListener("click",()=>{b.disabled=true;Promise.resolve().then(fn).catch(e=>new Notice(e.message)).finally(()=>b.disabled=false);});return b;
}
function textButton(parent, text, fn) { const b=parent.createEl("button",{text,attr:{type:"button"}});b.onclick=()=>Promise.resolve().then(fn).catch(e=>new Notice(e.message));return b; }
function field(parent,label,value="",type="text") {const row=parent.createEl("label",{cls:"ar-field",text:label});const input=row.createEl("input",{type,value});return input;}
function pickFile(accept,fn){const input=document.createElement("input");input.type="file";input.accept=accept;input.onchange=()=>{const file=input.files?.[0];if(file)Promise.resolve(fn(file)).catch(e=>new Notice(e.message));};input.click();}
class FeedModal extends Modal {
  constructor(plugin, feed) { super(plugin.app); this.plugin=plugin;this.feed=feed; }
  onOpen(){const root=this.contentEl;root.createEl("h2",{text:this.feed?"编辑订阅":"添加订阅"});
    const url=field(root,"RSS / Atom 地址",this.feed?.url||"","url"),title=field(root,"名称（留空自动获取）",this.feed?.title||""),group=field(root,"分组",this.feed?.group||"");
    const buttons=root.createDiv({cls:"ar-modal-actions"});
    textButton(buttons,"保存",async()=>{await this.plugin.upsertFeed({...(this.feed||{}),url:url.value,title:title.value,group:group.value});this.close();});
    textButton(buttons,"取消",()=>this.close());
  }
  onClose(){this.contentEl.empty();}
}
class ManageModal extends Modal {
  constructor(plugin){super(plugin.app);this.plugin=plugin;}
  onOpen(){const root=this.contentEl;root.empty();root.createEl("h2",{text:"管理订阅"});
    const tools=root.createDiv({cls:"ar-toolbar"});action(tools,"plus","添加订阅",()=>new FeedModal(this.plugin).open());
    action(tools,"file-input","导入 OPML",()=>pickFile(".opml,.xml",async file=>{await this.plugin.importFeeds(await file.text());this.onOpen();}));
    action(tools,"file-output","导出 OPML",()=>{const blob=new Blob([exportOPML(this.plugin.data.feeds)],{type:"application/xml"});const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="rss-subscriptions.opml";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});
    const list=root.createDiv({cls:"ar-manage-list"});
    if(!this.plugin.data.feeds.length)list.createEl("p",{text:"还没有订阅，可以粘贴订阅地址或导入 OPML。"});
    for(const f of this.plugin.data.feeds){const row=list.createDiv({cls:"ar-manage-row"});const name=row.createDiv();name.createDiv({text:f.title});name.createEl("small",{text:(f.group?f.group+" · ":"")+f.url});
      action(row,"pencil","编辑订阅",()=>new FeedModal(this.plugin,f).open());
      action(row,"trash-2","删除订阅",()=>{const m=new Modal(this.app);m.contentEl.createEl("p",{text:"删除订阅“"+f.title+"”？缓存和阅读状态会移除，已保存笔记保留。"});textButton(m.contentEl,"确认删除",async()=>{await this.plugin.removeFeed(f.id);m.close();this.onOpen();});textButton(m.contentEl,"取消",()=>m.close());m.open();});
    }
  }
  onClose(){this.contentEl.empty();}
}
class ReaderView extends ItemView {
  constructor(leaf,plugin){super(leaf);this.plugin=plugin;this.filter="unread";this.source="";this.query="";this.selected="";this.mobileArticle=false;}
  getViewType(){return VIEW;} getDisplayText(){return "RSS";} getIcon(){return "rss";}
  async onOpen(){this.contentEl.addClass("ar-reader");this.render();}
  selectedArticle(){return this.plugin.articles.find(a=>a.key===this.selected);}
  render(){
    const root=this.contentEl;root.empty();const shell=root.createDiv({cls:"ar-shell"+(this.mobileArticle?" ar-show-article":"")});
    const sidebar=shell.createDiv({cls:"ar-list-pane"});
    const head=sidebar.createDiv({cls:"ar-heading"});head.createSpan({cls:"ar-brand",text:"/ feeds"});const tools=head.createDiv({cls:"ar-toolbar"});
    action(tools,"refresh-cw",this.plugin.refreshing?"正在刷新":"刷新订阅",()=>this.plugin.refresh());
    action(tools,"plus","添加订阅",()=>new FeedModal(this.plugin).open());action(tools,"settings-2","管理订阅",()=>new ManageModal(this.plugin).open());
    const select=sidebar.createEl("select",{cls:"ar-source",attr:{"aria-label":"筛选订阅源"}});select.createEl("option",{value:"",text:"全部订阅"});
    const groups=[...new Set(this.plugin.data.feeds.map(f=>f.group).filter(Boolean))];
    for(const g of groups)select.createEl("option",{value:"group:"+g,text:"分组 · "+g});
    for(const f of this.plugin.data.feeds)select.createEl("option",{value:f.id,text:f.title});select.value=this.source;
    select.onchange=()=>{this.source=select.value;this.render();};
    const search=sidebar.createEl("input",{cls:"ar-search",attr:{type:"search",placeholder:"搜索文章…","aria-label":"搜索文章"}});search.value=this.query;
    search.oninput=()=>{this.query=search.value;this.renderList(list);};
    const tabs=sidebar.createDiv({cls:"ar-tabs"});for(const [id,label] of [["unread","未读"],["all","全部"],["star","收藏"]]){const b=textButton(tabs,label,()=>{this.filter=id;this.render();});b.toggleClass("is-active",id===this.filter);}
    const status=sidebar.createDiv({cls:"ar-status"});status.textContent=this.plugin.refreshing?"正在更新订阅…":this.plugin.data.feeds.length+" 个订阅 · "+this.plugin.articles.filter(a=>!this.plugin.data.states[a.key]?.read).length+" 篇未读";
    const failures=this.plugin.data.feeds.filter(f=>f.error);if(failures.length){const detail=sidebar.createEl("details",{cls:"ar-errors"});detail.createEl("summary",{text:failures.length+" 个订阅更新失败"});failures.forEach(f=>detail.createEl("p",{text:f.title+" · "+f.error}));}
    const list=sidebar.createDiv({cls:"ar-article-list"});this.renderList(list);
    this.articlePane=shell.createDiv({cls:"ar-article-pane"});this.renderArticle();
  }
  renderList(list){list.empty();const feeds=this.plugin.data.feeds;const visible=this.plugin.articles.filter(a=>{const s=this.plugin.data.states[a.key]||{};const f=feeds.find(f=>f.id===a.feed);return (!this.source||(this.source.startsWith("group:")?f?.group===this.source.slice(6):a.feed===this.source))&&(this.filter!=="unread"||!s.read)&&(this.filter!=="star"||s.star)&&(!this.query||(a.title+" "+a.excerpt+" "+(f?.title||"")+" "+(a.html||"").replace(/<[^>]*>/g," ")).toLowerCase().includes(this.query.toLowerCase()));});
    if(!visible.length){const empty=list.createDiv({cls:"ar-empty"});empty.createEl("p",{text:feeds.length?"这里暂时没有文章":"订阅你喜欢的博客，更新会出现在这里。"});if(!feeds.length)textButton(empty,"添加第一个订阅",()=>new FeedModal(this.plugin).open());}
    for(const a of visible.slice(0,500)){const state=this.plugin.data.states[a.key]||{};const row=textButton(list,"",async()=>{this.selected=a.key;this.mobileArticle=true;await this.plugin.state(a.key,{read:true},false);this.render();});row.className="ar-article-row"+(a.key===this.selected?" is-selected":"")+(!state.read?" is-unread":"");row.createDiv({cls:"ar-row-title",text:(state.star?"★ ":"")+a.title});row.createDiv({cls:"ar-row-meta",text:(feeds.find(f=>f.id===a.feed)?.title||"")+(a.date?" · "+new Date(a.date).toLocaleDateString():"")});row.createDiv({cls:"ar-row-excerpt",text:a.excerpt});}
    if(visible.length>500)list.createDiv({cls:"ar-empty",text:"显示前 500 篇，请搜索或筛选订阅源。"});
  }
  renderArticle(){const pane=this.articlePane;pane.empty();const a=this.selectedArticle();if(!a){pane.createDiv({cls:"ar-welcome",text:"选择一篇文章开始阅读"});return;}
    const toolbar=pane.createDiv({cls:"ar-reader-toolbar"});const back=action(toolbar,"arrow-left","返回文章列表",()=>{this.mobileArticle=false;this.render();});back.addClass("ar-mobile-back");const state=this.plugin.data.states[a.key]||{};
    action(toolbar,state.star?"star-off":"star",state.star?"取消收藏":"收藏文章",()=>this.plugin.state(a.key,{star:!state.star}));
    action(toolbar,state.read?"mail":"mail-open",state.read?"标记未读":"标记已读",()=>this.plugin.state(a.key,{read:!state.read}));
    action(toolbar,"file-down","保存为笔记",()=>this.plugin.saveArticle(a,false));action(toolbar,"image-down","保存笔记并下载图片",()=>this.plugin.saveArticle(a,true));
    if(a.url){action(toolbar,"book-open","尝试提取全文",async()=>{const r=await this.plugin.fetch(a.url);const html=fullText(r.data);const current=this.plugin.articles.find(item=>item.key===a.key);if(!current)throw new Error("文章已移除");current.html=html;current.excerpt=safeArticle(html,a.url,false).textContent.slice(0,220);await this.plugin.persistCache();this.renderArticle();new Notice("已提取正文");});action(toolbar,"panel-top","在 Obsidian 中打开原文",()=>this.plugin.openURL(a.url));action(toolbar,"external-link","在浏览器中打开原文",()=>require("electron").shell.openExternal(a.url));}
    const article=pane.createDiv({cls:"ar-prose"});article.createEl("h1",{text:a.title});article.createDiv({cls:"ar-byline",text:[a.author,a.date?new Date(a.date).toLocaleString():"",this.plugin.data.feeds.find(f=>f.id===a.feed)?.title].filter(Boolean).join(" · ")});
    const content=safeArticle(a.html,a.url||this.plugin.data.feeds.find(f=>f.id===a.feed)?.url);content.className="ar-body";article.appendChild(content);
    content.addEventListener("click",event=>{const link=event.target.closest("a");if(link){event.preventDefault();if(link.href)this.plugin.openURL(link.href).catch(e=>new Notice(e.message));}});
    article.createDiv({cls:"ar-footnote",text:"内容来自订阅源，可能只含摘要；可尝试提取全文或打开原文。"});
  }
}
class AmberRSSReader extends Plugin {
  async onload(){
    this.controllers=new Set();this.queue=Promise.resolve();this.articles=[];this.stopped=false;
    try{const data=await this.loadData();if(data && (!Array.isArray(data.feeds)||!data.states||typeof data.states!=="object"))throw new Error("RSS 设置格式损坏，已停止加载以保护原文件");this.data=data||{version:1,feeds:[],states:{}};}catch(e){new Notice(e.message,10000);return;}
    this.cachePath=this.manifest.dir+"/cache.json";
    if(await this.app.vault.adapter.exists(this.cachePath)){try{const c=JSON.parse(await this.app.vault.adapter.read(this.cachePath));if(!Array.isArray(c))throw new Error();this.articles=c.filter(a=>typeof a.key==="string"&&typeof a.html==="string"&&this.data.feeds.some(f=>f.id===a.feed));}catch{await this.app.vault.adapter.copy(this.cachePath,this.cachePath+".backup-"+Date.now());new Notice("RSS 缓存损坏，已备份；订阅及阅读状态保留。");}}
    this.registerView(VIEW,leaf=>new ReaderView(leaf,this));this.addCommand({id:"open",name:"打开订阅阅读",callback:()=>this.open()});
    this.addCommand({id:"refresh",name:"刷新订阅",callback:()=>this.refresh()});
    this.registerInterval(window.setInterval(()=>this.refresh().catch(e=>new Notice(e.message)),30*60*1000));
    this.app.workspace.onLayoutReady(()=>{this.startTimer=setTimeout(()=>this.refresh().catch(e=>new Notice(e.message)),4000);});
  }
  onunload(){this.stopped=true;clearTimeout(this.startTimer);for(const c of this.controllers)c.abort();}
  async fetch(url,options={}){if(this.stopped)throw new Error("RSS 已停止");const c=new AbortController();this.controllers.add(c);try{return await download(url,{...options,signal:c.signal});}finally{this.controllers.delete(c);}}
  notify(){for(const l of this.app.workspace.getLeavesOfType(VIEW))l.view.render();}
  serial(fn){const result=this.queue.then(fn);this.queue=result.catch(()=>{});return result;}
  async atomic(path,value){const fs=require("fs/promises"),nodePath=require("path"),base=this.app.vault.adapter.getBasePath();const target=nodePath.join(base,path),tmp=target+".tmp";await fs.writeFile(tmp,JSON.stringify(value),"utf8");await fs.rename(tmp,target);}
  persist(){return this.serial(()=>this.atomic(this.manifest.dir+"/data.json",this.data));}
  persistCache(){return this.serial(()=>this.atomic(this.cachePath,this.articles));}
  async state(id,patch,render=true){this.data.states[id]={...this.data.states[id],...patch};await this.persist();if(render)this.notify();}
  async open(){let leaf=this.app.workspace.getLeavesOfType(VIEW).find(l=>l.getRoot()===this.app.workspace.rootSplit);if(!leaf){const browser=this.app.workspace.getLeavesOfType("webviewer").find(l=>l.getRoot()===this.app.workspace.rootSplit);leaf=browser?this.app.workspace.createLeafInParent(browser.parent,browser.parent.children.length):this.app.workspace.getLeaf("tab");await leaf.setViewState({type:VIEW,active:true});}await this.app.workspace.revealLeaf(leaf);}
  async upsertFeed(input){
    const url=webURL(input.url?.trim());if(!url)throw new Error("请填写不带账号密码的 HTTP(S) 订阅地址");
    if(this.data.feeds.some(f=>f.url===url&&f.id!==input.id))throw new Error("此订阅已经添加");
    if(!input.id&&this.data.feeds.length>=200)throw new Error("第一版最多支持 200 个订阅");
    const existing=this.data.feeds.find(f=>f.id===input.id);if(input.id&&!existing)throw new Error("订阅已删除，请重新打开编辑窗口");
    const feed={id:input.id||key("feed",url),url,title:input.title?.trim()||new URL(url).hostname,group:input.group?.trim()||""};
    if(existing&&existing.url!==url){for(const a of this.articles.filter(a=>a.feed===existing.id))delete this.data.states[a.key];this.articles=this.articles.filter(a=>a.feed!==existing.id);}
    if(existing)Object.assign(existing,feed);else this.data.feeds.push(feed);await this.persist();await this.persistCache();this.notify();
    this.refresh([feed.id]).catch(e=>new Notice(e.message));
  }
  async importFeeds(source){const incoming=importOPML(source);const unique=incoming.filter((f,i)=>incoming.findIndex(a=>a.url===f.url)===i&&!this.data.feeds.some(a=>a.url===f.url));if(this.data.feeds.length+unique.length>200)throw new Error("最多支持 200 个订阅，请拆分 OPML");for(const f of unique)this.data.feeds.push({...f,id:key("feed",f.url)});await this.persist();this.notify();new Notice("已导入 "+unique.length+" 个订阅");this.refresh().catch(e=>new Notice(e.message));}
  async removeFeed(id){this.data.feeds=this.data.feeds.filter(f=>f.id!==id);for(const a of this.articles.filter(a=>a.feed===id))delete this.data.states[a.key];this.articles=this.articles.filter(a=>a.feed!==id);await this.persist();await this.persistCache();this.notify();}
  async refresh(ids){
    if(this.stopped)return;if(this.refreshing){this.refreshAgain=true;return;}this.refreshing=true;this.notify();
    const pending=this.data.feeds.filter(f=>!ids||ids.includes(f.id));
    try{const worker=async()=>{while(pending.length&&!this.stopped){const f=pending.shift(),url=f.url;try{const r=await this.fetch(url);const parsed=parseFeed(r.data,{...f,url:r.url});if(!this.data.feeds.includes(f)||f.url!==url)continue;
      this.articles=[...this.articles.filter(a=>a.feed!==f.id),...mergeArticles(this.articles.filter(a=>a.feed===f.id),parsed.articles,this.data.states)];if(parsed.title&&f.title===new URL(url).hostname)f.title=parsed.title;f.updated=new Date().toISOString();delete f.error;
    }catch(e){if(this.data.feeds.includes(f))f.error=e.message;}}};await Promise.all([worker(),worker(),worker()]);
      this.articles.sort((a,b)=>(b.date||"").localeCompare(a.date||""));this.articles=this.articles.filter((a,i)=>i<5000||this.data.states[a.key]?.star);
      await this.persistCache();await this.persist();
    }finally{this.refreshing=false;this.notify();if(this.refreshAgain&&!this.stopped){this.refreshAgain=false;this.refresh().catch(e=>new Notice(e.message));}}
  }
  async openURL(url){url=webURL(url);if(!url)throw new Error("链接无效");if(!this.app.internalPlugins.getPluginById("webviewer")?.enabled)return require("electron").shell.openExternal(url);let leaf=this.webLeaf;
    if(!leaf||!this.app.workspace.getLeafById(leaf.id)){const central=this.app.workspace.getLeavesOfType(VIEW)[0];leaf=central?this.app.workspace.createLeafInParent(central.parent,central.parent.children.length):this.app.workspace.getLeaf("tab");this.webLeaf=leaf;}
    await leaf.setViewState({type:"webviewer",state:{url},active:true});await this.app.workspace.revealLeaf(leaf);
  }
  async openSaved(file){let leaf=this.app.workspace.getLeavesOfType("markdown").find(l=>l.getRoot()===this.app.workspace.rootSplit&&l.view.file?.path===file.path);if(!leaf){const reader=this.app.workspace.getLeavesOfType(VIEW)[0];leaf=reader?this.app.workspace.createLeafInParent(reader.parent,reader.parent.children.length):this.app.workspace.getLeaf("tab");}await leaf.openFile(file,{active:true});await this.app.workspace.revealLeaf(leaf);}
  async ensureFolder(path){for(const part of path.split("/").map((_,i,a)=>a.slice(0,i+1).join("/"))){const f=this.app.vault.getAbstractFileByPath(part);if(!f)await this.app.vault.createFolder(part);else if(f instanceof TFile)throw new Error("目标文件夹位置存在同名文件");}}
  async saveArticle(a,images){
    if(this.saving)throw new Error("正在保存文章，请稍候");this.saving=true;
    try{const existing=this.data.states[a.key]?.saved;const note=existing&&this.app.vault.getAbstractFileByPath(existing);if(note instanceof TFile){await this.openSaved(note);new Notice("已打开保存过的笔记");return;}
      // Frontmatter identity survives user renames/moves and a lost local saved-path pointer.
      const found=this.app.vault.getMarkdownFiles().find(f=>this.app.metadataCache.getFileCache(f)?.frontmatter?.rss_id===a.key);if(found){await this.state(a.key,{saved:found.path},false);await this.openSaved(found);return;}
      const folder="RSS/收藏";await this.ensureFolder(folder);const date=(a.date||new Date().toISOString()).slice(0,10),base=folder+"/"+date+" "+filename(a.title);let path=base+".md",i=2;while(this.app.vault.getAbstractFileByPath(path))path=base+" "+i+++".md";
      const dom=safeArticle(a.html,a.url||this.data.feeds.find(f=>f.id===a.feed)?.url);let failures=0;
      if(images){const material=folder+"/素材/"+filename(path.split("/").pop().slice(0,-3))+"-"+a.key.slice(0,8);const imgs=[...dom.querySelectorAll("img")];if(imgs.length>30)new Notice("本次最多下载 30 张图片，其余保留远程链接");for(const img of imgs.slice(0,30)){try{const r=await this.fetch(img.src,{binary:true,maxBytes:15*1024*1024});const b=r.data;let ext="";if(b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))ext="png";else if(b[0]===255&&b[1]===216&&b[2]===255)ext="jpg";else if(/^GIF8[79]a/.test(b.subarray(0,6).toString()))ext="gif";else if(b.subarray(0,4).toString()==="RIFF"&&b.subarray(8,12).toString()==="WEBP")ext="webp";else throw new Error("不支持的图片格式");await this.ensureFolder(material);let dest=material+"/"+key("image",img.src).slice(0,16)+"."+ext;let suffix=2;while(this.app.vault.getAbstractFileByPath(dest))dest=material+"/"+key("image",img.src).slice(0,16)+"-"+suffix+++"."+ext;await this.app.vault.createBinary(dest,b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength));img.setAttribute("src","./素材/"+dest.split("/素材/")[1]);}catch{failures++;}}}
      let body=htmlToMarkdown(dom.innerHTML);
      const front={rss_id:a.key,title:a.title,source:a.url,author:a.author,published:a.date,tags:["rss"]};const yaml=Object.entries(front).map(([k,v])=>k+": "+JSON.stringify(v)).join("\n");
      const file=await this.app.vault.create(path,inertMarkdown("---\n"+yaml+"\n---\n\n# "+a.title.replace(/[\r\n]/g," ")+"\n\n"+body+"\n\n## 我的记录\n\n"));await this.state(a.key,{saved:file.path},false);await this.openSaved(file);new Notice(failures?"笔记已保存，"+failures+" 张图片下载失败，已保留远程链接":"笔记已保存");
    }finally{this.saving=false;}
  }
}
module.exports=AmberRSSReader;
