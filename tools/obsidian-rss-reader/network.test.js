const {test}=require('node:test'),assert=require('node:assert/strict'),http=require('http');
const {download}=require('./network');
test('bounded requests, redirects, invalid protocols and cancellation',async()=>{
 const server=http.createServer((req,res)=>{if(req.url==='/redirect'){res.writeHead(302,{location:'/ok'});res.end();}else if(req.url==='/wait'){}else if(req.url==='/large')res.end('x'.repeat(1000));else{res.setHeader('Content-Type','text/plain;charset=utf-8');res.end('测试');}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
 try {assert.equal((await download(base+'/redirect')).data,'测试');await assert.rejects(download(base+'/large',{maxBytes:100}),/大小/);await assert.rejects(download('file:///tmp/secret'),/无效/);const c=new AbortController();const request=download(base+'/wait',{signal:c.signal});setTimeout(()=>c.abort(),20);await assert.rejects(request,/取消/);}finally{server.closeAllConnections();await new Promise(r=>server.close(r));}
});
