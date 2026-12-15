'use strict';
/* Approved UI art only. Persisted definitions and world/character sprites stay intact. */
((root)=>{
 const data=root.MareItemArtData||(typeof require==='function'?require('./item-art-data.js'):null);
 const available=new Set(data.keys);
 const base='assets/ui/items-approved/';
 const normalize=value=>typeof value==='string'?value.split(/[?#]/)[0].replace(/^\.\//,''):'';
 const file=key=>key?(data.paths?.[key]||base+key+'.png'):null;
 const approvedPaths=new Set(data.keys.map(file));
 const scroll='assets/ui/profession-daily/change-profession.webp';
 approvedPaths.add(scroll);
 const isApprovedPath=value=>approvedPaths.has(normalize(value));
 function canonical(value){
   if(value===undefined||value===null)return null;
   const key=String(value);
   return available.has(key)?key:Object.hasOwn(data.aliases,key)?data.aliases[key]:null;
 }
 function pathForLegacy(value){
   const source=normalize(value);
   return file(Object.hasOwn(data.legacy,source)?data.legacy[source]:null);
 }
 function path(key,def){
   if(key&&typeof key==='object'){
     def=key;
     key=def.def??def.catalogId??def.id;
   }
   // Full-character cosmetics were explicitly excluded from this item-art approval.
   if(def?.id==='change-profession'||key==='change-profession'||key===276)return scroll;
   if(def?.kind==='visual-completo')return def.icon_path||null;
   const exact=canonical(key);
   if(exact)return file(exact);
   for(const identity of [def?.def,def?.catalogId,def?.id,def?.fruitId,def?.pearlId]){
     const resolved=canonical(identity);
     if(resolved)return file(resolved);
   }
   if(def?.kind==='haki-book')return file('item-61');
   if(def?.kind==='pearl-box')return file(canonical('pearl-box-'+def.boxLevel));
   // Identified items resolve before a generic legacy fallback, so the six
   // Akuma ranks and three reward boxes keep their individual approved artwork.
   return pathForLegacy(def?.icon_path||def?.icon||key);
 }
 const classes=Object.freeze({sword:0,brawler:2,gunner:4,rogue:12,cyborg:14,strategist:16,healer:31});
 const classPath=id=>Object.hasOwn(classes,id)?path(classes[id]):null;
 const api=Object.freeze({keys:data.keys,path,pathForLegacy,classPath,isApprovedPath});
 root.MareItemArt=api;if(typeof module!=='undefined')module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
