const assert=require('node:assert/strict');
const {test}=require('node:test');
const {validIntent}=require('../apps/account-client/game-session.js');

test('the login claim sends no client time, reward choice or character identity',()=>{
  assert.equal(validIntent('dailyLogin.claim',{}),true);
  for(const payload of [{day:1},{playedSeconds:10800},{characterId:'player'},{itemId:'laugh-tale-star'}])
    assert.equal(validIntent('dailyLogin.claim',payload),false);
});

test('forge upgrade accepts selected booster IDs while rejecting malformed and unrelated fields',()=>{
  const operation={type:'upgrade',expectedSeq:0,itemId:'equipment-1'};
  for(const selected of [{},{successItemId:'star-1'},{protectionItemId:'anchor-1'},{successItemId:'star-1',protectionItemId:'anchor-1'}])
    assert.equal(validIntent('forge.execute',{operation:{...operation,...selected}}),true);
  for(const selected of [{successItemId:''},{protectionItemId:1},{successItemId:'../../a'},{successItemId:'star-1',chance:1}])
    assert.equal(validIntent('forge.execute',{operation:{...operation,...selected}}),false);
});
