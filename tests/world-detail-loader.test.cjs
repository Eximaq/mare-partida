'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
function api(){const p=require('node:path').join(__dirname,'../world-detail-loader.js');const value=fs.existsSync(p)?require(p):null;assert.equal(typeof value?.create,'function','optional world details need a deferred loader');return value;}

test('world details start after the caller yields and concurrent requests share a single download',async()=>{
 const tasks=[],calls=[];
 const loader=api().create({baseURL:'https://game.test/world-detail-loader.js?v=revision-7',schedule:fn=>tasks.push(fn),loadScript:async url=>calls.push(url)});
 assert.equal(calls.length,0);assert.equal(tasks.length,0);
 const first=loader.request(),second=loader.request();assert.equal(first,second);assert.equal(calls.length,0);assert.equal(tasks.length,1);
 await tasks.shift()();assert.equal(await first,true);assert.equal(loader.state(),'ready');
 assert(calls.length>2);assert(calls.every(url=>new URL(url).searchParams.get('v')==='revision-7'));
 assert(calls.indexOf('https://game.test/world-environment-data.js?v=revision-7')<calls.indexOf('https://game.test/world-environment.js?v=revision-7'));
 for(const [before,after] of [['world-ambient-actions-data.js','world-ambient-actions.js'],['world-ambient-actions.js','world-ambient-actors.js'],['world-environment-data.js','world-reactions.js']]){
  const a=calls.findIndex(url=>new URL(url).pathname.endsWith('/'+before));
  const b=calls.findIndex(url=>new URL(url).pathname.endsWith('/'+after));
  assert(a>=0&&b>a, before+' must finish before '+after);
 }
 const count=calls.length;await loader.request();assert.equal(calls.length,count);
});

test('a failed decorative download resolves harmlessly and can be retried without repeating successful modules',async()=>{
 const tasks=[],calls=[];let broken=true;
 const loader=api().create({baseURL:'https://game.test/world-detail-loader.js',schedule:fn=>tasks.push(fn),loadScript:async url=>{calls.push(url);if(broken&&url.endsWith('/world-environment.js'))throw Error('offline');}});
 const first=loader.request();await tasks.shift()();assert.equal(await first,false);assert.equal(loader.state(),'failed');
 broken=false;const retry=loader.request({retry:true});await tasks.shift()();assert.equal(await retry,true);assert.equal(loader.state(),'ready');
 assert.equal(calls.filter(url=>url.endsWith('/world-environment-data.js')).length,1);
});
