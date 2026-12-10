const test=require('node:test');
const assert=require('node:assert/strict');
const zlib=require('node:zlib');
const {createHash}=require('node:crypto');
const {loadArchive}=require('../player-rework-zip.js');
function crc(bytes){let c=0xffffffff;for(const b of bytes){c^=b;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0);}return (c^0xffffffff)>>>0;}
function zip(name='frames/0.png',data=Buffer.from('png bytes'),method=8){
 const n=Buffer.from(name),packed=method===8?zlib.deflateRawSync(data):data,l=Buffer.alloc(30),c=Buffer.alloc(46),e=Buffer.alloc(22);
 l.writeUInt32LE(0x04034b50);l.writeUInt16LE(20,4);l.writeUInt16LE(method,8);l.writeUInt32LE(crc(data),14);l.writeUInt32LE(packed.length,18);l.writeUInt32LE(data.length,22);l.writeUInt16LE(n.length,26);
 c.writeUInt32LE(0x02014b50);c.writeUInt16LE(20,6);c.writeUInt16LE(method,10);c.writeUInt32LE(crc(data),16);c.writeUInt32LE(packed.length,20);c.writeUInt32LE(data.length,24);c.writeUInt16LE(n.length,28);
 const offset=l.length+n.length+packed.length;e.writeUInt32LE(0x06054b50);e.writeUInt16LE(1,8);e.writeUInt16LE(1,10);e.writeUInt32LE(c.length+n.length,12);e.writeUInt32LE(offset,16);
 return {bytes:Buffer.concat([l,n,packed,c,n,e]),central:offset};
}
const sha=b=>createHash('sha256').update(b).digest('hex');
for(const method of [0,8])test('reads exact stored/deflate bytes '+method,async()=>{const {bytes}=zip(undefined,Buffer.from([0,255,1,2]),method),a=await loadArchive(bytes,sha(bytes));assert.deepEqual(a.entries,['frames/0.png']);assert.deepEqual(await a.read('frames/0.png'),new Uint8Array([0,255,1,2]));assert.ok(Object.isFrozen(a.entries));await assert.rejects(a.read('missing'),/not found/);});
test('rejects wrong digest and invalid digest',async()=>{const {bytes}=zip();await assert.rejects(loadArchive(bytes,'0'.repeat(64)),/SHA/);await assert.rejects(loadArchive(bytes,'bad'),/SHA/);});
test('owns input bytes and returns independent output',async()=>{const {bytes}=zip();const a=await loadArchive(bytes);bytes.fill(0);const first=await a.read('frames/0.png');first[0]=0;assert.equal(Buffer.from(await a.read('frames/0.png')).toString(),'png bytes');});
for(const name of ['../x.png','a/../x.png','/x.png','C:/x.png','a\\x.png','a\0x.png','a//x.png'])test('rejects unsafe name '+JSON.stringify(name),async()=>{await assert.rejects(loadArchive(zip(name).bytes),/path/);});
test('rejects encrypted, zip64, unknown compression, multidisk',async()=>{for(const type of ['encrypted','zip64','method','disk']){const {bytes,central:c}=zip();if(type==='encrypted')bytes.writeUInt16LE(1,c+8);if(type==='zip64')bytes.writeUInt32LE(0xffffffff,c+24);if(type==='method')bytes.writeUInt16LE(99,c+10);if(type==='disk')bytes.writeUInt16LE(1,bytes.length-18);await assert.rejects(loadArchive(bytes),/Unsupported|ZIP64/);}});
test('rejects oversized entry before decompression',async()=>{const {bytes,central:c}=zip();bytes.writeUInt32LE(100*1024*1024,c+24);await assert.rejects(loadArchive(bytes),/limit/);});
test('rejects CRC damage',async()=>{const {bytes,central:c}=zip(undefined,Buffer.from('abc'),0);bytes[30+12]^=1;const a=await loadArchive(bytes);await assert.rejects(a.read('frames/0.png'),/CRC/);});
test('rejects invalid local metadata and truncated archives',async()=>{const {bytes}=zip();bytes.writeUInt16LE(0,8);await assert.rejects(loadArchive(bytes),/local/);await assert.rejects(loadArchive(zip().bytes.subarray(0,20)),/ZIP/);});
test('bounds decompressed length even with forged metadata',async()=>{const {bytes,central:c}=zip(undefined,Buffer.alloc(1024,65));bytes.writeUInt32LE(2,c+24);bytes.writeUInt32LE(2,22);const a=await loadArchive(bytes);await assert.rejects(a.read('frames/0.png'),/size|limit/);});
test('HD renderers share one pending archive and isolate revisions of a reused URL',async t=>{
 const {create}=require('../player-rework-hd-assets.js');
 const data=Buffer.from('PNG fixture'),id=sha(data),name=id+'.png';
 const original=zip(name,data,0).bytes,updated=zip(name,data,8).bytes;
 const index=bytes=>({schema:'hd-source-archives-v1',sources:{[id]:{archive:'wardrobe.zip',path:name,bytes:data.length}},
  archives:[{file:'wardrobe.zip',sha256:sha(bytes),bytes:bytes.length}]});
 let requests=0,response=original;
 const oldFetch=globalThis.fetch;
 t.after(()=>{globalThis.fetch=oldFetch;});
 globalThis.fetch=async()=>{requests++;return {ok:true,arrayBuffer:async()=>response};};
 const options={baseURL:'https://render-test.invalid/',decode:bytes=>Buffer.from(bytes)};
 const first=create(index(original),options),second=create(index(original),options);
 const key='assets/'+name;
 assert.deepEqual(await Promise.all([first.load(key),second.load(key)]),[data,data]);
 assert.equal(requests,1);
 assert.equal(first.snapshot().residentBytes,original.length+data.length);
 response=updated;
 assert.deepEqual(await create(index(updated),options).load(key),data);
 assert.equal(requests,2);
 assert.deepEqual(await first.load(key),data);
 assert.equal(requests,2);
});

test('default HD stores share verified PNG decoding, retry failures and bound decoded memory',async t=>{
 const {create}=require('../player-rework-hd-assets.js');
 const oldFetch=globalThis.fetch,oldImage=globalThis.Image;
 t.after(()=>{globalThis.fetch=oldFetch;if(oldImage===undefined)delete globalThis.Image;else globalThis.Image=oldImage;});
 let decodes=0,failNext=false;
 globalThis.Image=class{
  constructor(){this.width=this.naturalWidth=1024;this.height=this.naturalHeight=1024;}
  async decode(){decodes++;await Promise.resolve();if(failNext){failNext=false;throw Error('decode failed');}}
 };
 const bodies=new Map();
 function sample(n,method=0){
  const data=Buffer.from('decoded-cache-fixture-'+n),id=sha(data),name=id+'.png',bytes=zip(name,data,method).bytes;
  const file='sample-'+n+'-'+method+'.zip';bodies.set(file,bytes);
  return {key:'assets/'+name,index:{schema:'hd-source-archives-v1',sources:{[id]:{archive:file,path:name,bytes:data.length}},archives:[{file,sha256:sha(bytes),bytes:bytes.length}]}};
 }
 globalThis.fetch=async url=>({ok:true,arrayBuffer:async()=>bodies.get(new URL(url).pathname.split('/').pop())});
 const options={baseURL:'https://decoded-cache.invalid/'},a=sample('a');
 const first=create(a.index,options),second=create(a.index,options);
 const [one,two]=await Promise.all([first.load(a.key),second.load(a.key)]);
 assert.equal(decodes,1,'different stores must coalesce the image decode as well as the ZIP request');
 assert.equal(one,two);
 const revision=sample('a',8);await create(revision.index,options).load(revision.key);
 assert.equal(decodes,2,'changed archive integrity metadata must use its own entry');
 const broken=sample('retry');failNext=true;
 await assert.rejects(create(broken.index,options).load(broken.key),/decode failed/);
 await create(broken.index,options).load(broken.key);assert.equal(decodes,4);
 for(let n=0;n<7;n++){const s=sample(n);await create(s.index,options).load(s.key);}
 const before=decodes;await first.load(a.key);
 assert.equal(decodes,before+1,'more than 24 MiB of decoded pixels must evict the oldest source');
 assert.equal(one.naturalWidth,1024,'eviction must not invalidate an image retained by a renderer');
});
