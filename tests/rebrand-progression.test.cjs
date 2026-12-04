'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const T=require('../talent-system.js');
const Talents=require('../talent-ui.js');
const Studio=require('../character-studio.js');
const Compendium=require('../compendium-ui.js');
require('../haki-system.js');
require('../haki-ui.js');

test('talent overview fits all 21 nodes and their labels instead of opening with the final tier clipped',()=>{
  const game=T.migrate({classId:'gunner',level:5,achievements:{},talentVersion:2,talentBuilds:{}});
  const config=Talents.configFor(game,T.empty());
  for(const [width,height] of [[680,510],[480,390],[330,470]]){
    const view=Talents.overview(width,height);
    assert.ok(view.s>0);
    for(const node of config.nodes){
      assert.ok(view.x+(node.x-95)*view.s>=0,node.id+' left label');
      assert.ok(view.x+(node.x+95)*view.s<=width,node.id+' right label');
      assert.ok(view.y+(node.y-48)*view.s>=0,node.id+' icon top');
      assert.ok(view.y+(node.y+116)*view.s<=height,node.id+' label bottom');
    }
    assert.ok(view.y+(config.root.y+125)*view.s<=height,'root and label fit');
  }
});

test('Haki access shows each live prerequisite without treating ownership of the book as consumption',()=>{
  const low={level:5,has_haki_unlocked:false,inventory:[{kind:'haki-book'}]};
  const before=JSON.stringify(low),blocked=global.MareHakiUI.requirements(low);
  assert.equal((blocked.match(/data-requirement-met="false"/g)||[]).length,2);
  assert.match(blocked,/Seu nível: 5/);
  assert.match(blocked,/2,5%/);
  assert.match(blocked,/Don Krieg/);
  const high=global.MareHakiUI.requirements({...low,level:50});
  assert.equal((high.match(/data-requirement-met="true"/g)||[]).length,1);
  assert.equal((high.match(/data-requirement-met="false"/g)||[]).length,1);
  assert.equal(JSON.stringify(low),before);
});

test('appearance access preserves the real blocker and introduces no purchase or unlock operation',()=>{
  const html=Studio.blockedAppearance('Requer VIP ativo.');
  assert.match(html,/Requer VIP ativo\./);
  assert.doesNotMatch(html,/<button|data-.*action|data-panel=/);
  assert.match(Studio.blockedAppearance('<script>indisponível</script>'),/&lt;script&gt;/);
});

test('online compendium rules do not promise the demonstration copy grant',()=>{
  const online=Compendium.rules({onlineFruits:{}}),demo=Compendium.rules({});
  assert.match(online,/possui/);
  assert.doesNotMatch(online,/concede uma cópia/);
  assert.match(demo,/concede uma cópia/);
  assert.match(online,/0,1%/);
});
