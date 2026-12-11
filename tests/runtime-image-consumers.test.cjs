'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const test=require('node:test');
const vm=require('node:vm');
const root=path.resolve(__dirname,'..');

function pvpFixture({reduced=false,publishedBase=null}={}){
  const requests=[],createdURLs=[],revokedURLs=[],timers=new Map();let timerId=0;
  class Element{
    constructor(tag){this.tagName=tag.toUpperCase();this.children=[];this.dataset={};this.events=new Map();this.open=false;}
    append(...children){for(const child of children){child.parentElement=this;this.children.push(child);}}
    setAttribute(){}
    addEventListener(type,listener){this.events.set(type,listener);}
    showModal(){this.open=true;}
    close(){this.open=false;}
    remove(){this.parentElement.children=this.parentElement.children.filter(child=>child!==this);}
    focus(){}
    closest(){return null;}
    querySelector(tag){return this.children.find(child=>child.tagName===tag.toUpperCase())||this.children.map(child=>child.querySelector(tag)).find(Boolean);}
  }
  class AssetURL extends URL{
    static createObjectURL(){const value='blob:result-'+createdURLs.length;createdURLs.push(value);return value;}
    static revokeObjectURL(value){revokedURLs.push(value);}
  }
  const document={body:new Element('body'),activeElement:null,baseURI:'https://game.example/mare/',
    currentScript:{src:'https://game.example/mare/pvp-result.js?v=release'},
    documentElement:{getAttribute:()=>publishedBase},createElement:tag=>new Element(tag)};
  const context={document,URL:AssetURL,Event,matchMedia:()=>({matches:reduced}),
    fetch:async url=>{requests.push(url);return {ok:true,blob:async()=>({type:'image/gif'})};},
    addEventListener(){},dispatchEvent(){},setTimeout(fn){timers.set(++timerId,fn);return timerId;},clearTimeout(id){timers.delete(id);}};
  vm.runInNewContext(fs.readFileSync(path.join(root,'pvp-result.js'),'utf8'),context,{filename:'pvp-result.js'});
  return {api:context.MarePvpResult,document,requests,createdURLs,revokedURLs};
}
const flush=()=>new Promise(resolve=>setImmediate(resolve));

test('PvP restarts the compact GIF for replay while reusing its downloaded bytes',async()=>{
  const f=pvpFixture();
  assert.equal(f.api.show({key:'match:1',outcome:'win'}),true);await flush();
  assert.deepEqual(f.requests,['https://game.example/mare/assets/ui/pvp-results/victory.gif?v=release']);
  assert.equal(f.document.body.querySelector('img').src,'blob:result-0');
  f.api.dismiss();
  assert.deepEqual(f.revokedURLs,['blob:result-0']);
  assert.equal(f.api.show({key:'match:1',outcome:'win',replay:true}),true);await flush();
  assert.equal(f.requests.length,1);
  assert.equal(f.document.body.querySelector('img').src,'blob:result-1');
  f.api.dismiss();
});

test('reduced motion selects the static WebP and preserves a published asset base',()=>{
  const f=pvpFixture({reduced:true,publishedBase:'https://cdn.example/commit/assets/ui/pvp-results/'});
  assert.equal(f.api.show({key:'match:2',outcome:'loss'}),true);
  assert.equal(f.document.body.querySelector('img').src,'https://cdn.example/commit/assets/ui/pvp-results/defeat.webp?v=release');
  assert.deepEqual(f.requests,[]);
  f.api.dismiss();
});
