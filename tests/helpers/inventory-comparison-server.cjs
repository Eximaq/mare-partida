'use strict';
const http=require('node:http');
const fs=require('node:fs/promises');
const path=require('node:path');
const root=path.resolve(__dirname,'../..');
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8',
  '.json':'application/json','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.woff2':'font/woff2',
  '.ogg':'audio/ogg','.mp3':'audio/mpeg','.wav':'audio/wav'};

async function startComparisonServer(){
  const server=http.createServer(async(req,res)=>{
    try{
      const url=new URL(req.url,'http://localhost'),name=decodeURIComponent(url.pathname);
      const file=path.resolve(root,name==='/'?'index.html':'.'+name);
      if(!file.startsWith(root+path.sep)){res.writeHead(403);res.end('Forbidden');return;}
      const body=await fs.readFile(file);
      res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');
      res.end(req.method==='HEAD'?undefined:body);
    }catch(error){res.writeHead(error.code==='ENOENT'||error.code==='EISDIR'?404:400);res.end('Not found');}
  });
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
  return {url:'http://127.0.0.1:'+server.address().port+'/',close:()=>new Promise((resolve,reject)=>server.close(error=>error?reject(error):resolve()))};
}
module.exports={startComparisonServer};
