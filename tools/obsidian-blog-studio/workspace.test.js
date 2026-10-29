"use strict";
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
function setup(){
 const context={module:{exports:{}},require:name=>name==='obsidian'?{Plugin:class{},ItemView:class{},Modal:class{},Notice:class{},Menu:class{},TFile:class{},TFolder:class{},MarkdownView:class{},PluginSettingTab:class{},Setting:class{}}:require(name),window:{clearTimeout(){},setTimeout(){}}};
 vm.runInNewContext(fs.readFileSync(__dirname+'/plugin.js','utf8'),context);const plugin=new context.module.exports(),root={},leaves=[],selected=[];
 plugin.settings={entryFile:'_dashboard/博客索引.md'};plugin.backend={};plugin.currentPath='_posts/example.md';plugin.ensureSide=async()=>{};plugin.scheduleRefresh=()=>{};
 plugin.app={vault:{getAbstractFileByPath:()=>null},workspace:{rootSplit:root,leftSplit:{expand(){}},rightSplit:{expand(){}},getActiveViewOfType:()=>null,getLeavesOfType:type=>type==='markdown'?leaves:[],setActiveLeaf:leaf=>selected.push(leaf),requestSaveLayout(){},revealLeaf:async()=>{}}};
 const make=path=>{const leaf={view:{file:{path}},getRoot:()=>root,detach(){this.detached=true;const i=leaves.indexOf(this);if(i>=0)leaves.splice(i,1);}};leaf.view.leaf=leaf;leaves.push(leaf);return leaf;};
 return {plugin,leaves,selected,make};
}
test('opening the blog entry in the only editor restores an article instead of leaving the index selected',async()=>{
 const {plugin,make}=setup(),index=make(plugin.settings.entryFile),article={path:'_posts/example.md',mtime:1};plugin.articles=()=>[article];let opened;
 plugin.openArticle=async path=>{opened=path;index.view.file={path};};await plugin.openStudio();assert.equal(opened,article.path);assert.equal(index.detached,undefined);
});
test('opening the entry in another tab preserves the existing article and removes only the entry tab',async()=>{
 const {plugin,make,selected}=setup(),article=make('_posts/example.md'),index=make(plugin.settings.entryFile);plugin.articles=()=>[{path:article.view.file.path,mtime:1}];plugin.openArticle=async()=>{throw new Error('Existing article should be reused');};
 await plugin.openStudio();assert.equal(selected[0],article);assert.equal(index.detached,true);assert.equal(article.detached,undefined);
});
test('refresh removes stale and duplicate plugin panels without touching the editor',()=>{
 const {plugin}=setup(),store=new Map(),rendered=[];const make=(id,owner)=>({view:{plugin:owner,render:()=>rendered.push(id)},detach(){this.detached=true;}});
 const current=make('current',plugin),stale=make('stale',{}),duplicate=make('duplicate',plugin);store.set('amber-blog-navigation',[current,stale,duplicate]);plugin.app.workspace.getLeavesOfType=type=>store.get(type)||[];
 plugin.refresh();assert.deepEqual(rendered,['current']);assert.equal(stale.detached,true);assert.equal(duplicate.detached,true);assert.equal(current.detached,undefined);
});
test('plugin unload terminates owned preview and detaches its own panel types',()=>{
 const {plugin}=setup();let stopped=false,detached=0;plugin.backend={stop(){stopped=true;}};plugin.app.workspace.getLeavesOfType=()=>[{detach(){detached++;}}];plugin.onunload();assert.equal(stopped,true);assert.equal(detached,6);assert.equal(plugin.unloaded,true);
});
test('sidebar cleanup removes only empty side tabs and preserves an empty central editor',()=>{
 const {plugin}=setup(),left={},right={},central={},removed=[];plugin.app.workspace.leftSplit=left;plugin.app.workspace.rightSplit=right;plugin.app.workspace.getLeavesOfType=type=>type==='empty'?[left,right,central].map((root,i)=>({getRoot:()=>root,detach:()=>removed.push(i)})):[];plugin.cleanupSidebarTabs();assert.deepEqual(removed,[0,1]);
});
test('workbench count uses the Git plugin file collection rather than a collapsed directory count',async()=>{
 const {plugin}=setup();plugin.backend.gitInfo=async()=>({branch:'main',changes:2,head:'same'});plugin.gitStatus={head:'same',branch:'main'};plugin.app.plugins={plugins:{'obsidian-git':{gitReady:true,refresh:async()=>{},cachedStatus:{all:[{path:'a'},{path:'b'},{path:'c'}]}}}};await plugin.refreshGit();assert.equal(plugin.gitStatus.changes,3);
});
test('returning to the studio removes branch history without recreating it',async()=>{const {plugin,make}=setup();make('_posts/example.md');let detached=false;const base=plugin.app.workspace.getLeavesOfType;plugin.app.workspace.getLeavesOfType=type=>type==='amber-blog-history'?[{detach(){detached=true;}}]:base(type);plugin.ensureGitHistory=()=>{throw Error('History must only open from Git');};await plugin.openStudio();assert.equal(detached,true);});
test('history is hidden whenever the Git tab is not selected',()=>{const {plugin}=setup(),classes=new Set();const host={classList:{add:c=>classes.add(c),toggle:(c,on)=>on?classes.add(c):classes.delete(c)}};let selected=false;const git={tabHeaderEl:{classList:{contains:()=>selected}}};plugin.app.workspace.getLeavesOfType=type=>type==='git-view'?[git]:type==='amber-blog-history'?[{parent:{containerEl:host,children:[{}]}}]:[];plugin.syncGitHistoryVisibility();assert.ok(classes.has('bs-history-hidden'));selected=true;plugin.syncGitHistoryVisibility();assert.equal(classes.has('bs-history-hidden'),false);});
test('image paste intercepts only blog articles and passes local images to the importer',()=>{const {plugin}=setup();let prevented=0,imported=0;plugin.insertArticleImages=async files=>{imported+=files.length;};const event={clipboardData:{files:[{name:'shot.png',type:'image/png'}]},preventDefault(){prevented++;}};plugin.handleEditorImages(event,{}, {file:{path:'notes.md'}});assert.equal(prevented,0);plugin.handleEditorImages(event,{}, {file:{path:'_drafts/new.md'}});assert.equal(prevented,1);assert.equal(imported,1);});
test('preparation saves blog editor buffers before invoking the pipeline and leaves unrelated notes alone',async()=>{const {plugin}=setup(),order=[];plugin.preparation={busy:false,run:async kind=>{order.push(kind);return {state:'done'};}};plugin.app.workspace.getLeavesOfType=type=>type==='markdown'?[{view:{file:{path:'_drafts/a.md'},save:async()=>order.push('save')}},{view:{file:{path:'other.md'},save:async()=>{throw Error('Not a blog article');}}}]:[];await plugin.runPreparation('all');assert.deepEqual(order,['save','all']);});
test('unloading the workspace disposes the preparation runner',()=>{const {plugin}=setup();let disposed=false;plugin.preparation={dispose:()=>disposed=true};plugin.backend={stop(){}};plugin.onunload();assert.equal(disposed,true);});
