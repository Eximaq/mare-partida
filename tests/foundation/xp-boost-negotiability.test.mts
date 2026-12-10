import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {getGameCatalog} from '../../apps/game-server/src/gameplay/catalog.js';
import {itemTradeRestriction} from '../../apps/game-server/src/characters/item-negotiability.js';
import type {OriginalItemInstance} from '@mare/shared';

const batch=createRequire(import.meta.url)('../../inventory-batch.js');
const {items}=getGameCatalog();
const item=(def:number,extra:object={}):OriginalItemInstance=>({id:'legacy-boost',def,level:1,plus:0,locked:false,obtainedAt:1,qty:2,...extra});

test('every XP boost is ineligible for negotiation without requiring an instance binding',()=>{
 const boosts=items.filter(def=>def.kind==='xp-boost');
 assert.ok(boosts.some(def=>def.defIndex===186),'include daily and weekly contract rewards');
 assert.ok(boosts.some(def=>def.id==='kairoseki-xp-boost'));
 for(const def of boosts){
  assert.equal(itemTradeRestriction(item(def.defIndex)),'bound',def.name);
  assert.equal(itemTradeRestriction(item(def.defIndex,{tradable:true,origin:'Missões semanais'})),'bound','client metadata cannot override canonical XP policy');
 }
 assert.equal(itemTradeRestriction(item(0)),null,'ordinary unlocked equipment remains negotiable');
});

test('XP boosts cannot be sold in individual or batch NPC sales, but remain consumable and stackable',()=>{
 for(const def of items.filter(def=>def.kind==='xp-boost')){
  const boost=item(def.defIndex),state={inventory:[boost],equipment:{}};
  assert.ok(batch.reason(boost,items),'individual sale is denied');
  assert.ok(batch.preview(state,[boost.id],items).error,'batch sale is denied');
  const compacted=batch.compact([boost,{...boost,id:'second-stack'}],items);
  assert.equal(compacted.length,1);assert.equal(compacted[0].qty,4);
  const consumed=batch.consume(compacted,boost.id,1);
  assert.equal(consumed.length,1);assert.equal(consumed[0].qty,3);
 }
 assert.equal(batch.reason(item(0),items),'','ordinary equipment remains sellable');
});
