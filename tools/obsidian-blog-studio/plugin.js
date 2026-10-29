"use strict";
const {Plugin,ItemView,Modal,Notice,Menu,TFile,TFolder,MarkdownView,PluginSettingTab,Setting,setIcon,setTooltip,parseYaml,stringifyYaml}=require("obsidian");
const path=require("node:path");
const {KINDS,SNIPPETS,filename,isArticle,publicationPath,category,renderScaffold,snippet,routeURL,filterArticles}=require("./core");
const {Backend}=require("./backend");
const {Preparation,STEPS}=require("./preparation");
const {ContentStore,imageMarkdown}=require("./content");
const {createEditors,GALLERY,LINKS}=require("./editors");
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
