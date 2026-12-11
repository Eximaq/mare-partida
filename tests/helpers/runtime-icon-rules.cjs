'use strict';
const {entries}=require('../../assets/ui/icon-formats/manifest.json');
const paths=new Map(entries.map(entry=>[entry.source,entry.runtime]));
module.exports=rules=>JSON.parse(JSON.stringify(rules,(_key,value)=>paths.get(value)??value));
