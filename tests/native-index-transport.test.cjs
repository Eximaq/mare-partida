'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {gzipSync}=require('node:zlib');
const Native=require('../player-rework-native-hd.js');
const path='tools/rework-base-hd/index.json';

async function transport(suffix,read,run,{compressed=true,decompression=true}={}){
  const previous={fetch:global.fetch,map:global.MareNativeIndexTransport,decompress:global.DecompressionStream};
  const base='https://native-transport.test/'+suffix+'/';
  const calls=[];
  global.MareNativeIndexTransport=compressed?{[path]:{url:'tools/rework-base-hd/index.123abc.json.gz',encoding:'gzip'}}:{};
  if(!decompression)global.DecompressionStream=undefined;
  global.fetch=async(url,options)=>{calls.push({url:String(url),options});return read(String(url),options);};
  try{await run(base,calls);}
  finally{global.fetch=previous.fetch;global.MareNativeIndexTransport=previous.map;global.DecompressionStream=previous.decompress;}
}

test('native index gzip is streamed once and the parsed payload is shared',async()=>{
  assert.equal(typeof Native.loadIndex,'function');
  await transport('compressed',()=>new Response(gzipSync('{"records":[{"id":"signed"}]}')),
    async(base,calls)=>{
      const [a,b]=await Promise.all([Native.loadIndex(path,base),Native.loadIndex(path,base)]);
      assert.deepEqual(a,{records:[{id:'signed'}]});
      assert.strictEqual(a,b);
      assert.equal(calls.length,1);
      assert.equal(calls[0].url,base+'tools/rework-base-hd/index.123abc.json.gz');
    });
});

test('already decoded HTTP gzip is not decompressed a second time',async()=>{
  assert.equal(typeof Native.loadIndex,'function');
  await transport('http-gzip',()=>new Response('{"records":[]}',{headers:{'Content-Encoding':'gzip'}}),
    async(base,calls)=>{
      assert.deepEqual(await Native.loadIndex(path,base),{records:[]});
      assert.equal(calls.length,1);
    });
});

test('invalid compressed payload falls back once to the versioned original JSON',async()=>{
  assert.equal(typeof Native.loadIndex,'function');
  await transport('broken',url=>new Response(url.endsWith('.gz')?'corrupt':'{"records":[1]}'),
    async(base,calls)=>{
      assert.deepEqual(await Native.loadIndex(path,base,{revision:'approved-42',cache:'no-cache'}),{records:[1]});
      assert.deepEqual(calls.map(r=>r.url),[base+'tools/rework-base-hd/index.123abc.json.gz',base+path+'?revision=approved-42']);
      assert.ok(calls.every(r=>r.options.cache==='no-cache'));
    });
});

test('a browser without gzip streams uses the original JSON without a failed probe',async()=>{
  assert.equal(typeof Native.loadIndex,'function');
  await transport('no-stream',()=>new Response('{"records":[]}'),async(base,calls)=>{
    assert.deepEqual(await Native.loadIndex(path,base),{records:[]});
    assert.deepEqual(calls.map(r=>r.url),[base+path]);
  },{decompression:false});
});

test('transport metadata cannot move native index requests to another origin',async()=>{
  assert.equal(typeof Native.loadIndex,'function');
  await transport('origin',()=>new Response('{"records":[]}'),async(base,calls)=>{
    global.MareNativeIndexTransport[path].url='https://unrelated.test/private.json.gz';
    assert.deepEqual(await Native.loadIndex(path,base),{records:[]});
    assert.deepEqual(calls.map(r=>r.url),[base+path]);
  });
});

test('failed gzip and JSON reads retry, and a new hash never reuses older data',async()=>{
  let available=false;
  await transport('retry',url=>available
    ?new Response(gzipSync(JSON.stringify({version:url.includes('next')?2:1})))
    :new Response('unavailable',{status:503}),async(base,calls)=>{
    await assert.rejects(Native.loadIndex(path,base),/HTTP 503/);
    assert.equal(calls.length,2,'one gzip attempt and one original JSON fallback');
    available=true;
    assert.deepEqual(await Native.loadIndex(path,base),{version:1});
    global.MareNativeIndexTransport[path].url='tools/rework-base-hd/index.next.json.gz';
    assert.deepEqual(await Native.loadIndex(path,base),{version:2});
    assert.equal(calls.length,4);
  });
});
