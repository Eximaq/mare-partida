const test=require('node:test'),assert=require('node:assert/strict');
const {pixelEvidence,classifyRaster}=require('../tools/audit-online-animation-raster.cjs');
test('raster evidence counts real nontransparent pixels, bounds and RGBA changes',()=>{
 const bytes=Buffer.from([0,0,0,0, 1,2,3,255, 4,5,6,128, 0,0,0,0]);
 const baseline=Buffer.alloc(16),result=pixelEvidence(bytes,2,2,baseline);
 assert.equal(result.opaquePixels,2);assert.deepEqual(result.bounds,[0,0,2,2]);
 assert.equal(result.changedPixels,2);assert.match(result.sha256,/^[a-f0-9]{64}$/);
 assert.equal(pixelEvidence(bytes,2,2,bytes).changedPixels,0);
});
test('a selected route with blank or unchanged clothing cannot be reported as visible rendered equipment',()=>{
 const row={selected:true,slot:'boots',hidden:false,omitted:[],frames:[{opaquePixels:5,changedPixels:0}]};
 assert.equal(classifyRaster(row),'no-visible-item-change');
 assert.equal(classifyRaster({...row,frames:[{opaquePixels:0,changedPixels:5}]}),'blank-frame');
 assert.equal(classifyRaster({...row,frames:[{opaquePixels:5,changedPixels:2}]}),'rendered-with-pixel-change');
 assert.equal(classifyRaster({...row,hidden:true}),'hidden-by-policy');
 assert.equal(classifyRaster({...row,slot:'weapon',frames:[{opaquePixels:5,changedPixels:null}]}),'rendered-native-weapon');
 assert.equal(classifyRaster({...row,omitted:['boots']}),'partial-route');
 assert.equal(classifyRaster({...row,selected:false}),'no-hd');
});
