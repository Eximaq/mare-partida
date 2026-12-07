'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {recommend,cardPosition,inventoryScroll,restoreInventoryScroll}=require('../kaizoku-guide.js');

test('a indicação usa os requisitos vigentes e ignora destinos indisponíveis',()=>{
  const options=[
    {id:'starter',recommended:[1,5]},
    {id:'next',recommended:[6,10]},
    {id:'locked',recommended:[7,14]},
  ];
  const archipelago={
    regions:[{id:'main'},{id:'locked',locked:true}],
    list:id=>id==='main'?options:[{id:'unreleased',recommended:[1,30]}],
    canTravel:(id,level)=>id==='starter'?level>=1:id==='next'?level>=6:id==='unreleased',
  };
  assert.equal(recommend(archipelago,0),undefined);
  assert.equal(recommend(archipelago,1).id,'starter');
  assert.equal(recommend(archipelago,7).id,'next');
  assert.equal(recommend(archipelago,99).id,'next');
});

test('o cartão fica na área visível sem cobrir o alvo quando existe espaço',()=>{
  for(const [width,height] of [[360,640],[390,844],[640,360],[844,390],[1366,768],[1920,1080]]){
    const view={left:0,top:0,right:width,bottom:height};
    const target={left:12,top:height/2-20,right:80,bottom:height/2+20};
    const cardWidth=Math.min(350,width-24),cardHeight=140;
    const result=cardPosition(view,target,cardWidth,cardHeight);
    assert.ok(result.x>=8&&result.x+cardWidth<=width-8);
    assert.ok(result.y>=8&&result.y+cardHeight<=height-8);
    assert.ok(result.y>=target.bottom||result.y+cardHeight<=target.top||result.x>=target.right);
  }
});

test('recriar os painéis do inventário preserva as posições de leitura',()=>{
  const old={scrollTop:8,querySelectorAll:()=>[{scrollTop:46},{scrollTop:92}]};
  const nodes=[{scrollTop:0},{scrollTop:0}];
  const current={scrollTop:0,querySelectorAll:()=>nodes};
  restoreInventoryScroll(current,inventoryScroll(old));
  assert.deepEqual([current.scrollTop,...nodes.map(node=>node.scrollTop)],[8,46,92]);
});
