import {test} from 'node:test';
import assert from 'node:assert/strict';
import type {OriginalItemInstance} from '@mare/shared';
import {getGameCatalog} from '../../apps/game-server/src/gameplay/catalog.js';
import {itemTradeQuantity,itemTradeRestriction,itemTradeStackable} from '../../apps/game-server/src/characters/item-negotiability.js';
import {marketItemDetails} from '../../apps/game-server/src/characters/market.js';

const items=getGameCatalog().items;
const relic=(def:number):OriginalItemInstance=>({id:'regional-'+def,def,level:1,plus:0,rarity:'legendary',locked:false,obtainedAt:1,qty:9999});

test('regional relics expose their complete negotiable stacks to trade and the marketplace',()=>{
  for(let def=262;def<276;def++){
    const item=relic(def),details=marketItemDetails(item);
    assert.equal(itemTradeRestriction(item),null);
    assert.equal(itemTradeStackable(items[def]),true);
    assert.equal(itemTradeQuantity(item),9999);
    assert.equal(details.catalogId,def);
    assert.equal(details.category,def<269?'consumables':'materials');
    assert.equal(details.rarity,'legendary');
    assert.equal(details.stackable,true);
    assert.equal(details.quantity,9999);
    assert.equal(details.level,null);
    assert.equal(details.potential,null);
    assert.deepEqual(details.attributes,{});
  }
});

test('ordinary locks and character binding still protect regional relics during negotiation',()=>{
  for(const def of [262,269]){
    assert.equal(itemTradeRestriction({...relic(def),locked:true}),'locked');
    assert.equal(itemTradeRestriction({...relic(def),binding:'character',boundToCharacter:'10000000-0000-4000-8000-000000000001'}),'bound');
    assert.equal(itemTradeQuantity({...relic(def),qty:1}),1);
  }
});
