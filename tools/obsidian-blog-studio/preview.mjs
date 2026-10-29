/** Run the project's own Hexo and expose its actual generated article routes. */
import process from 'node:process';
import {createRequire} from 'node:module';
import path from 'node:path';
const option=name=>process.argv[process.argv.indexOf(name)+1];
const root=path.resolve(option('--root')),port=Number(option('--port'));
const require=createRequire(path.join(root,'package.json'));
const Hexo=require('hexo');
const hexo=new Hexo(root,{draft:true,port,ip:'127.0.0.1'});
let server,closing=false;
async function close(){if(closing)return;closing=true;try{server?.close();await hexo.exit();}finally{process.exit(0);}}
process.on('SIGTERM',close);process.on('SIGINT',close);
try{
 await hexo.init();
 hexo.extend.filter.register('server_middleware',function(app){
  app.use('/__amber_studio__/routes',(req,res,next)=>{
   if(req.method!=='GET')return next();
   res.setHeader('Content-Type','application/json; charset=utf-8');res.setHeader('Cache-Control','no-store');
   res.end(JSON.stringify({root:hexo.config.root,routes:hexo.locals.get('posts').map(p=>({source:p.source,path:p.path,title:p.title})),drafts:true}));
  });
 },0);
 server=await hexo.call('server',{draft:true,port,ip:'127.0.0.1'});
 const rootURL='http://127.0.0.1:'+port;
 console.log('AMBER_STUDIO_READY '+JSON.stringify({url:rootURL,root:hexo.config.root}));
}catch(error){console.error(error.stack||error);process.exitCode=1;await hexo.exit(error);process.exit(1);}
