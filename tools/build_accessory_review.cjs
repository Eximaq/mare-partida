'use strict';
// Self-contained owner review. Embedded files are the actual runtime WebPs.
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),read=relative=>fs.readFileSync(path.join(root,relative));
const catalog=require('../item-catalog.js').create({forge:require('../forge-system.js'),prison:require('../prison-system.js'),haki:require('../haki-system.js'),akuma:require('../akuma-system.js'),hakiProgression:require('../haki-progression.js')}).items;
const manifest=JSON.parse(read('assets/ui/accessory-sets/manifest.json'));
const sets=require('../equipment-sets.js').definitions.filter(set=>set.pieces[0].catalogId>=276);
const uri=(relative,mime)=>'data:'+mime+';base64,'+read(relative).toString('base64');
const pearls=JSON.parse(read('assets/ui/strength-pearls/manifest.json'));
const data={sets,totals:manifest.totals,items:manifest.items.map(item=>({...item,...catalog[item.catalogId],image:uri(item.icon.path,'image/webp')})),before:[10,11,20,27,28].map(id=>({...catalog[id],catalogId:id,image:uri('assets/ui/items-approved/item-'+id+'.png','image/png')})),pearls:pearls.items.map(item=>({...item,...catalog[item.catalogId],description:'Símbolo de Força adicionado à pérola vermelha. O nível, o bônus e as regras da pérola permanecem iguais.',image:uri(item.icon.path,'image/webp'),beforeImage:uri(item.previousApprovedIcon.path,'image/png')}))};
const encoded=JSON.stringify(data).replace(/</g,'\\u003c');
const html=read('tools/accessory-review-template.html').toString().replace('/* ACCESSORY_REVIEW_DATA */',encoded);
const output=process.argv[2]?path.resolve(process.argv[2]):path.join(root,'docs/preview-acessorios.html');
fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,html);
console.log(JSON.stringify({output,bytes:Buffer.byteLength(html),icons:data.items.length,sets:data.sets.length,externalRequests:0}));
