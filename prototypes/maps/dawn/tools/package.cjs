'use strict';
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const out=path.resolve(root,'../dawn-output');
const map=require('../map-data.js');
const mimeTypes={'.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.svg':'image/svg+xml'};
function localFile(relative){
  if(typeof relative!=='string'||/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(relative))throw new Error('Expected a local project file: '+relative);
  const absolute=path.resolve(root,relative);
  if(absolute!==root&&!absolute.startsWith(root+path.sep))throw new Error('File is outside the preview project: '+relative);
  return absolute;
}
const embedded={};
for(const [key,relative]of Object.entries(map.assets||{})){
  const file=localFile(relative),mime=mimeTypes[path.extname(file).toLowerCase()];
  if(!mime)throw new Error('Unsupported image format: '+relative);
  embedded[key]='data:'+mime+';base64,'+fs.readFileSync(file).toString('base64');
}
if(!Object.keys(embedded).length)throw new Error('DawnMap.assets does not contain any images');
const scriptNames=[];
let html=fs.readFileSync(path.join(root,'index.html'),'utf8');
// Replace local scripts in their declared order, including Luffy frame metadata.
html=html.replace(/<script\b([^>]*?)\bsrc\s*=\s*(["'])([^"']+)\2([^>]*)>\s*<\/script\s*>/gi,(_,before,quote,name,after)=>{
  scriptNames.push(name);
  // This one shared runtime is the only dependency allowed outside the preview.
  const file=name==='../../../world-ambient-motion.js'?path.resolve(root,name):localFile(name);
  const code=fs.readFileSync(file,'utf8').replace(/<\/script/gi,'<\\/script');
  return '<script'+before+after+'>\n'+code+'\n</script>';
});
if(!scriptNames.length)throw new Error('No local scripts were found in index.html');
html=html.replace(/<script\b/i,'<script>window.DAWN_EMBEDDED_ASSETS='+JSON.stringify(embedded)+';</script>\n<script');
if(/<script\b[^>]*\bsrc\s*=/i.test(html)||/<link\b[^>]*\bhref\s*=/i.test(html))throw new Error('External dependency still present');
fs.mkdirSync(out,{recursive:true});
const target=path.join(out,'Vila_Dawn_Preview.html');fs.writeFileSync(target,html);
console.log(JSON.stringify({file:target,bytes:fs.statSync(target).size,embeddedImages:Object.keys(embedded),embeddedScripts:scriptNames}));
