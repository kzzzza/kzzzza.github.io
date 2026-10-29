"use strict";
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),net=require('node:net');
const {discoverContext,exec,freePort,Backend}=require('./backend');
function fixture(t){const dir=fs.mkdtempSync(path.join(os.tmpdir(),'blog-studio-test-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));fs.mkdirSync(path.join(dir,'blog/source'),{recursive:true});fs.mkdirSync(path.join(dir,'blog/scaffolds'));fs.writeFileSync(path.join(dir,'blog/package.json'),'{"hexo":{"version":"8"}}');fs.writeFileSync(path.join(dir,'blog/_config.yml'),'theme: demo');return {dir,root:path.join(dir,'blog'),vault:path.join(dir,'blog/source')};}
test('Hexo root is found independently of an enclosing Git root',async t=>{
 const {dir,root,vault}=fixture(t);await exec('git',['init','-q'],dir);const backend=new Backend(vault,root);backend.node={path:process.execPath};await backend.initialize();assert.equal(fs.realpathSync(backend.context.hexoRoot),fs.realpathSync(root));assert.equal(fs.realpathSync(backend.context.gitRoot),fs.realpathSync(dir));
});
test('unrelated notes folders are rejected and absent thought scaffolds have a usable fallback',t=>{
 const {dir,root,vault}=fixture(t);assert.throws(()=>discoverContext(os.tmpdir()));const b=new Backend(vault,root);assert.match(b.readScaffold('thought'),/{{ title }}/);assert.equal(b.context.vaultRoot,vault);assert.ok(dir);
});
test('widgets list valid nested HTML files without importing external content',t=>{
 const {root,vault}=fixture(t);fs.mkdirSync(path.join(root,'source/_widgets/demo'),{recursive:true});fs.writeFileSync(path.join(root,'source/_widgets/demo/counter.html'),'demo');fs.writeFileSync(path.join(root,'source/_widgets/.private.html'),'private');const b=new Backend(vault,root);assert.deepEqual(b.widgets(),['demo/counter']);
});
test('argument arrays pass shell-looking titles literally',async t=>{
 const {root}=fixture(t);const text='中文 $(echo should-not-run) "quoted"';const result=await exec(process.execPath,['-e','process.stdout.write(process.argv[1])',text],root);assert.equal(result,text);
});
test('preview startup is shared, serves metadata, and stop only terminates the owned process',async t=>{
 const {root,vault}=fixture(t);fs.writeFileSync(path.join(root,'preview.mjs'),`import http from 'node:http';const p=Number(process.argv[process.argv.indexOf('--port')+1]);const server=http.createServer((req,res)=>{res.setHeader('content-type','application/json');res.end(JSON.stringify({routes:[{source:'_posts/a.md',path:'a/'}]}));});server.listen(p,'127.0.0.1',()=>console.log('AMBER_STUDIO_READY '+JSON.stringify({url:'http://127.0.0.1:'+p,root:'/'})));process.on('SIGTERM',()=>server.close(()=>process.exit()));`);
 const b=new Backend(vault,root,{previewPort:await freePort(4390)});b.node={path:process.execPath};t.after(()=>b.stop());const first=b.start();assert.equal(first,b.start());await first;assert.equal(b.state,'running');assert.equal((await b.manifest()).routes[0].source,'_posts/a.md');const child=b.child;b.stop();assert.equal(b.state,'stopped');assert.equal(b.child,null);await new Promise(resolve=>child.once('exit',resolve));
});

test('stopping during environment discovery cancels startup before a process is spawned',async t=>{
 const {root,vault}=fixture(t),b=new Backend(vault,root);let release;b.initialize=()=>new Promise(resolve=>{release=()=>{b.node={path:process.execPath};resolve();};});const startup=b.start();b.stop();release();await assert.rejects(startup,/取消/);assert.equal(b.child,null);assert.equal(b.state,'stopped');
});
test('Git change count expands untracked folders into files and keeps a staged rename as one change',async t=>{
 const {dir,root,vault}=fixture(t);await exec('git',['init','-q'],dir);await exec('git',['config','user.name','Example'],dir);await exec('git',['config','user.email','author@example.com'],dir);fs.writeFileSync(path.join(dir,'old.txt'),'tracked');await exec('git',['add','.'],dir);await exec('git',['-c','commit.gpgsign=false','commit','-qm','initial'],dir);
 fs.mkdirSync(path.join(root,'extra'));for(const n of ['a','b','c'])fs.writeFileSync(path.join(root,'extra',n),'sample');await exec('git',['mv','old.txt','new.txt'],dir);
 const b=new Backend(vault,root);b.context.gitRoot=dir;assert.equal((await b.gitInfo()).changes,4);
});
test('Git history includes branch lanes, commit metadata and read-only details',async t=>{
 const {dir,root,vault}=fixture(t);await exec('git',['init','-q','-b','main'],dir);await exec('git',['config','user.name','Example'],dir);await exec('git',['config','user.email','author@example.com'],dir);await exec('git',['add','.'],dir);await exec('git',['-c','commit.gpgsign=false','commit','-qm','initial'],dir);await exec('git',['checkout','-qb','feature'],dir);fs.writeFileSync(path.join(dir,'feature.txt'),'feature');await exec('git',['add','.'],dir);await exec('git',['-c','commit.gpgsign=false','commit','-qm','feature change'],dir);await exec('git',['checkout','-q','main'],dir);fs.writeFileSync(path.join(dir,'main.txt'),'main');await exec('git',['add','.'],dir);await exec('git',['-c','commit.gpgsign=false','commit','-qm','main change'],dir);
 const b=new Backend(vault,root);b.context.gitRoot=dir;const graph=await b.gitHistory();assert.ok(graph.includes('|'));assert.ok(graph.includes('feature change'));assert.ok(graph.includes('main change'));assert.ok(graph.includes('\x1e'));const info=await b.gitInfo();assert.match(await b.gitCommit(info.head),/main change/);await assert.rejects(()=>b.gitCommit('--all'));
});
