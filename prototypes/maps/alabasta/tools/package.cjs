'use strict';
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),out=path.resolve(root,'../alabasta-output'),dawn=path.resolve(root,'../dawn');
const M=require('../map-data.js'),embedded={};
function localFile(relative){
 if(typeof relative!=='string'||/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(relative))throw new Error('Expected a local file');
 const absolute=path.resolve(root,relative);
 if(!absolute.startsWith(root+path.sep)&&!absolute.startsWith(dawn+path.sep+'assets'+path.sep+'luffy'+path.sep))throw new Error('Unexpected dependency: '+relative);
 return absolute;
}
for(const [key,file]of Object.entries(M.assets))embedded[key]='data:image/png;base64,'+fs.readFileSync(localFile(file)).toString('base64');
const scripts=[];
let html=fs.readFileSync(path.join(root,'index.html'),'utf8').replace(/<script\b([^>]*?)\bsrc\s*=\s*(["'])([^"']+)\2([^>]*)>\s*<\/script\s*>/gi,(_,a,q,name,b)=>{
 scripts.push(name);return '<script'+a+b+'>\n'+fs.readFileSync(localFile(name),'utf8').replace(/<\/script/gi,'<\\/script')+'\n</script>';
});
html=html.replace(/<script\b/i,'<script>window.ALABASTA_EMBEDDED_ASSETS='+JSON.stringify(embedded)+';</script>\n<script');
if(/<script\b[^>]*\bsrc\s*=/i.test(html))throw Error('External dependency still present');
fs.mkdirSync(out,{recursive:true});const file=path.join(out,'Deserto_Alabasta_Preview.html');fs.writeFileSync(file,html);
console.log(JSON.stringify({file,bytes:fs.statSync(file).size,images:Object.keys(embedded).length,scripts:scripts.length}));
