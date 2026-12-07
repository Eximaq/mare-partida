'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {audit}=require('../tools/audit-online-zoan-raster.cjs');

for(const only of [['not-a-registered-form'],['phoenix','not-a-registered-form']]){
 test('a mistyped transformation filter cannot silently approve incomplete coverage: '+only.join(','),async()=>{
  const outDir=fs.mkdtempSync(path.join(os.tmpdir(),'kaizoku-zoan-audit-'));
  try{
   await assert.rejects(audit({outDir,only}),/Unknown transformation filter/);
   assert.equal(fs.existsSync(path.join(outDir,'report.json')),false,'a rejected filter cannot leave a successful report');
  }finally{fs.rmSync(outDir,{recursive:true,force:true});}
 });
}
