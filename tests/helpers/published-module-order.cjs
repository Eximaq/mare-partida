'use strict';
const assert=require('node:assert/strict');
const {parse}=require('acorn');

// Inspect scripts actually referenced by the published entry. A module may be
// one file or one private scope inside an ordered publication bundle.
function publishedScripts(html,read){
 return [...html.matchAll(/<script\b[^>]*\bsrc="([^"]+)"[^>]*>/g)].map((match,index)=>{
  const url=new URL(match[1],'https://published.example/');
  const name=url.pathname.slice(1),code=read(name);
  return {index,name,url,code,tag:match[0],tree:null};
 });
}
function exportedModule(scripts,symbol){
 const found=[];
 for(const script of scripts){
  if(!script.code.includes(symbol))continue;
  script.tree??=parse(script.code,{ecmaVersion:'latest',sourceType:'script'});
  const visit=node=>{
   if(!node||typeof node!=='object')return;
   if(node.type==='AssignmentExpression'&&node.operator==='='){
    const left=node.left;
    if(left.type==='MemberExpression'&&
       (left.computed?left.property.value:left.property.name)===symbol)found.push({script,offset:node.start});
   }
   for(const value of Object.values(node)){
    if(Array.isArray(value))for(const child of value)visit(child);
    else if(value&&typeof value==='object')visit(value);
   }
  };
  visit(script.tree);
 }
 assert.equal(found.length,1,`${symbol} must be defined exactly once by loaded scripts`);
 assert.match(found[0].script.tag,/\bdefer\b/,`${symbol} must retain ordered deferred execution`);
 assert(!/\basync\b/.test(found[0].script.tag),`${symbol} cannot race its consumers`);
 return found[0];
}
function assertBefore(provider,consumer,message){
 assert(provider.script.index<consumer.script.index||
  provider.script.index===consumer.script.index&&provider.offset<consumer.offset,message);
}
module.exports={publishedScripts,exportedModule,assertBefore};
