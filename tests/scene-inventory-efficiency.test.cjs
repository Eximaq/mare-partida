'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),batch=require('../inventory-batch.js');
const defs=[{kind:'haki-book',rarity:'rare'},{kind:'xp-boost',rarity:'rare'},{kind:'gear'}];
const unit={id:'book',def:0,rarity:'rare',level:1,locked:false,qty:9,obtainedAt:1};
test('separate quantities survive automatic compact, rejoin without loss, never mutate the source',()=>{
 const input=[unit],next=batch.restack?.(input,defs,'book',4,'split:one',new Set(),10);
 assert.deepEqual(next?.map(i=>i.qty),[5,4]);assert.equal(unit.qty,9);
 assert.deepEqual(batch.compact(next,defs),next);
 assert.deepEqual(batch.restack(next,defs,'split:one',0,null,new Set(),10),input);
 assert.deepEqual(batch.restack(next,defs,'book',0,null,new Set(),10),input);
});
test('no protected transfers, invalid quantities, overflow, item mismatches or duplicated identifiers',()=>{
 assert.equal(typeof batch.restack,'function');
 for(const x of [{locked:true},{reserved:true},{def:2},{origin:'Pacote de Apoiador'},{binding:'account'},{boundToCharacter:'c'}])
  assert.equal(batch.restack([{...unit,...x}],defs,unit.id,2,'split:n',new Set(),5),null);
 for(const n of [9,10,-1,2.1,NaN])assert.equal(batch.restack([unit],defs,'book',n,'split:n',new Set(),5),null);
 assert.equal(batch.restack([unit],defs,'book',1,'split:n',new Set(['book']),5),null);
 assert.equal(batch.restack([unit],defs,'book',1,'split:n',new Set(),1),null);
 const other={...unit,id:'split:one'};
 assert.equal(batch.restack([unit,other],defs,'book',1,other.id,new Set(),5),null);
 for(const x of [{def:1},{locked:true},{level:2},{qty:99999},{origin:'Pacote de Apoiador'}])
  assert.equal(batch.restack([unit,{...other,...x}],defs,'book',0,null,new Set(),5),null);
 assert.equal(batch.restack([unit,other],defs,'book',0,null,new Set([other.id]),5),null);
});
test('viewport cache keeps visible tiles, bounds old ones and releases each exactly once',()=>{
 const cache=require('../world-surface-cache.js'),dead=[];
 assert.equal(typeof cache.tiles,'function');
 const layer=cache.tiles({size:256,width:2048,height:1024,capacity:4,make:(x,y)=>({x,y,close(){dead.push(this)}})});
 const ctx={drawImage(){}};layer.draw(ctx,0,0,256,256);layer.draw(ctx,0,0,256,256);
 assert.equal(layer.size(),1);for(let x=256;x<2048;x+=256)layer.draw(ctx,x,0,256,256);
 assert.equal(layer.size(),4);layer.release();layer.release();assert.equal(new Set(dead).size,8);assert.equal(dead.length,8);
});
test('inventory render key ignores unrelated revisions but includes locks, quantity, resources and equipment',()=>{
 const ui=require('../inventory-controls.js'),s={inventory:[{...unit}],equipment:{},gold:10};
 const key=ui.signature(s);s.version=7;assert.equal(ui.signature(s),key);
 for(const m of [()=>s.inventory[0].qty--,()=>s.inventory[0].locked=true,()=>s.gold++,()=>s.equipment.head=unit]){
  const old=ui.signature(s);m();assert.notEqual(ui.signature(s),old);
 }
});

test('manual stacking respects the lower per-definition limits of regional rewards',()=>{
 const materials=[{kind:'guardian-material',stackLimit:10}];
 const second={...unit,id:'split:two',qty:2};
 assert.equal(batch.restack([unit,second],materials,unit.id,0,null,new Set(),10),null);
 assert.equal(batch.restack([unit,{...second,qty:1}],materials,unit.id,0,null,new Set(),10)[0].qty,10);
});
