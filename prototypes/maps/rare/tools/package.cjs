'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'..'),repo=path.resolve(root,'../../..');
const out=path.resolve(process.argv[2]||path.join(root,'../rare-output'));
const map=require('../map-data.js');
function source(relative){
  if(typeof relative!=='string'||/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(relative))throw new Error('Dependência deve ser local: '+relative);
  const file=path.resolve(root,relative);
  const own=file.startsWith(root+path.sep),actor=file.startsWith(path.resolve(root,'../dawn/assets/luffy')+path.sep);
  const shared=['world-ambient-motion.js','prototypes/maps/dawn/camera-profile.js','prototypes/maps/dawn/wind.js','prototypes/maps/dawn/shore-motion.js'].some(p=>file===path.join(repo,p));
  if(!own&&!actor&&!shared)throw new Error('Dependência fora do contrato: '+relative);
  return fs.readFileSync(file);
}
const assets={};
for(const [name,relative]of Object.entries(map.assets))assets[name]='data:image/png;base64,'+source(relative).toString('base64');
const scripts=[];let html=fs.readFileSync(path.join(root,'index.html'),'utf8');
html=html.replace(/<script\b([^>]*?)\bsrc\s*=\s*(["'])([^"']+)\2([^>]*)>\s*<\/script\s*>/gi,(_,before,quote,name,after)=>{
  const code=source(name).toString('utf8');new vm.Script(code,{filename:name});scripts.push(name);
  return '<script'+before+after+'>\n'+code.replace(/<\/script/gi,'<\\/script')+'\n</script>';
});
html=html.replace(/<script\b/i,'<script>window.RARE_EMBEDDED_ASSETS='+JSON.stringify(assets)+';</script>\n<script');
if(!scripts.length||/<script\b[^>]*\bsrc\s*=/i.test(html)||/<link\b[^>]*\bhref\s*=/i.test(html))throw new Error('Pacote ainda depende de arquivos externos');
fs.mkdirSync(out,{recursive:true});const file=path.join(out,'Ilha_Animais_Raros.html');fs.writeFileSync(file,html);
const report={file:path.basename(file),bytes:fs.statSync(file).size,embeddedImages:Object.keys(assets),embeddedScripts:scripts,standalone:true};
fs.mkdirSync(path.join(root,'verification'),{recursive:true});fs.writeFileSync(path.join(root,'verification/package.json'),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({file,...report},null,2));
