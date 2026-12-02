'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const repo=path.resolve(__dirname,'../..'),preview=path.join(repo,'prototypes/maps/alubarna');
const out=path.resolve(process.argv[2]||path.join(repo,'artifacts/alubarna'));
const assetRoot=path.join(repo,'assets/alubarna-city/modular-hd'),atlas=JSON.parse(fs.readFileSync(path.join(assetRoot,'atlas.json'),'utf8'));
const images={};
for(const name of Object.values(atlas.sheets))images[name]='data:image/png;base64,'+fs.readFileSync(path.join(assetRoot,name)).toString('base64');
for(const kind of ['idle','walk'])for(const dir of ['north','south','east']){
 const name='luffy-'+kind+'-'+dir+'.png';images[name]='data:image/png;base64,'+fs.readFileSync(path.join(repo,'prototypes/maps/dawn/assets/luffy',name)).toString('base64');
}
const shared=new Set(['world-map-exports-data.js','alubarna-map-data.js','alubarna-world.js','alubarna-city-map-data.js','world-map-exports.js','world-system.js','world-ambient-motion.js','alubarna-living-data.js','alubarna-living-terrain.js','alubarna-living-world.js','prototypes/maps/dawn/camera-profile.js','prototypes/maps/dawn/assets/luffy/metadata.js']);
const scripts=[];let html=fs.readFileSync(path.join(preview,'index.html'),'utf8');
html=html.replace(/<script\b([^>]*?)\bsrc\s*=\s*(["'])([^"']+)\2([^>]*)>\s*<\/script\s*>/gi,(_,before,quote,relative,after)=>{
 const file=path.resolve(preview,relative),key=path.relative(repo,file).split(path.sep).join('/');
 if(file!==path.join(preview,'demo.js')&&!shared.has(key))throw new Error('Módulo fora do contrato de exportação: '+relative);
 const code=fs.readFileSync(file,'utf8');new vm.Script(code,{filename:key});scripts.push(key);
 return '<script'+before+after+'>\n'+code.replace(/<\/script/gi,'<\\/script')+'\n</script>';
});
html=html.replace(/<script\b/i,'<script>window.ALUBARNA_EMBEDDED='+JSON.stringify({atlas,images})+';</script>\n<script');
const links=[...html.matchAll(/<link\b[^>]*\bhref\s*=\s*(["'])(.*?)\1/gi)].map(match=>match[2]);
if(!scripts.length||/<script\b[^>]*\bsrc\s*=/i.test(html)||links.some(href=>!href.startsWith('data:')))throw new Error('Dependência externa no HTML exportado.');
fs.mkdirSync(out,{recursive:true});const file=path.join(out,'Alubarna.html');fs.writeFileSync(file,html);
const report={file:path.basename(file),bytes:fs.statSync(file).size,embeddedImages:Object.keys(images),embeddedScripts:scripts,standalone:true};
fs.mkdirSync(path.join(repo,'docs/review/alubarna'),{recursive:true});fs.writeFileSync(path.join(repo,'docs/review/alubarna/package-verification.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({file,...report},null,2));
