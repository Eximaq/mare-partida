'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'../../../..'),preview=path.resolve(__dirname,'..'),out=path.resolve(root,'../deliverables');
function localFile(from,relative){
  if(typeof relative!=='string'||/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(relative))throw Error('Expected local file');
  const file=path.resolve(from,relative);if(!file.startsWith(root+path.sep))throw Error('Asset leaves repository');return file;
}
global.MareMapExportData={};require(path.join(root,'boss-arena-map-data.js'));require(path.join(preview,'preview-data.js'));
const embedded={};for(const key of ['architecture','props','materials'])embedded[key]='data:image/png;base64,'+fs.readFileSync(path.join(root,'assets/quest-dungeons/boss-arena-living',key+'.png')).toString('base64');
for(const [key,file]of Object.entries(BossPreviewMap.assets))embedded[key]='data:image/png;base64,'+fs.readFileSync(localFile(preview,file)).toString('base64');
let html=fs.readFileSync(path.join(preview,'index.html'),'utf8');const names=[];
html=html.replace(/<script\b([^>]*?)\bsrc\s*=\s*(["'])([^"']+)\2([^>]*)>\s*<\/script\s*>/gi,(_,before,quote,name,after)=>{names.push(name);return'<script'+before+after+'>\n'+fs.readFileSync(localFile(preview,name),'utf8').replace(/<\/script/gi,'<\\/script')+'\n</script>';});
html=html.replace(/<script\b/i,'<script>window.BOSS_ARENA_EMBEDDED_ASSETS='+JSON.stringify(embedded)+';</script>\n<script');
const scripts=[...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script\s*>/gi)];for(const [i,entry]of scripts.entries())new vm.Script(entry[1],{filename:'Masmorra_dos_Chefes_Preview.html#'+i});
const externalScriptRefs=(html.match(/<script\b[^>]*\bsrc\s*=/gi)||[]).length;if(externalScriptRefs)throw Error('External script remains');
fs.mkdirSync(out,{recursive:true});const file=path.join(out,'Masmorra_dos_Chefes_Preview.html');fs.writeFileSync(file,html);
const report={file:path.basename(file),bytes:fs.statSync(file).size,embeddedImages:Object.keys(embedded).length,embeddedScripts:names,scriptBlocks:scripts.length,externalScriptRefs,syntaxPassed:true,sha256:crypto.createHash('sha256').update(html).digest('hex'),scope:'Conteúdo e sintaxe do HTML; sem execução DOM no navegador.'};
fs.writeFileSync(path.join(preview,'verification/package.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));
