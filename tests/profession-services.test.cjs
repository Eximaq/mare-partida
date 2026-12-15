const {test}=require('node:test'),assert=require('node:assert/strict');
const R=require('node:fs').existsSync(require('node:path').join(__dirname,'../profession-services.js'))?require('../profession-services.js'):{};
test('party presence takes the strongest personal specialist from eligible participants only',()=>{
 const group=[{profession:'command',level:10},{profession:'navigator',level:5},{profession:'navigator',level:7}];
 assert.deepEqual(R.presence?.(group),{command:10,navigator:7});
 assert.deepEqual(R.presence?.(group.slice(1,2)),{command:0,navigator:5});
 assert.deepEqual(R.presence?.([]),{command:0,navigator:0});
});
test('officer presence grows to five percent without reducing navigator shares',()=>{
 const levels=[1,4,5,6,7,9,10];
 assert.deepEqual(levels.map(level=>R.percent('command',level)),[0,0,2,2,3,3,5]);
 assert.deepEqual(levels.map(level=>R.percent('navigator',level)),[0,0,5,5,7,7,10]);
 assert.equal(R.reward(1100n,10,'command'),1155n);
});
test('ordinary individual amounts including boosts receive one extra and only a level ten navigator can exceed an ordinary ceiling',()=>{
 assert.equal(R.reward?.(125,10,'navigator'),138);
 assert.equal(R.reward(110n,10,'command'),116n);
 assert.equal(R.reward(98,7,'navigator',100),100);
 assert.equal(R.reward(98,10,'navigator',100),108);
 assert.equal(R.reward(0,10,'navigator'),0);
 assert.equal(R.reward(99999999999999999n,0,'command'),99999999999999999n);
});
test('quotes follow catalogue prices with one final rounding for the entire batch',()=>{
 assert.equal(R.quote?.(35,3,2,7)?.total,134);
 assert.equal(R.quote(100,3,2,7).total,383);
 assert.equal(R.quote(1,1,1,10).total,1);
 assert.equal(R.quote(100,1,3,6),null);
 assert.equal(R.quote(100,1,1,0),null);
 assert.equal(R.quote(100,1,1,4).total,95);
 assert.equal(R.quote(100,1,3,10).total,160);
 assert.deepEqual([3,5,8].map(n=>R.mealPrice(35,n,2)),[3500,5250,7000]);
});
test('seasoning has independent 5% odds per eligible monster only for the cook',()=>{
 const rolls=[.049,.05,.7,0];const rng=()=>rolls.shift();
 assert.deepEqual(R.materialDrop('doctor',2,()=>.029),{key:'herb',quantity:2});
 assert.deepEqual(R.materialDrop('carpenter',1,()=>.03),{key:'timber',quantity:0});
 assert.equal(R.materialDrop('navigator',1,rng),null);
 assert.equal(R.materialDrop('command',1,rng),null);
 assert.equal(R.brewCost(2,2),40);
 assert.equal(R.brewCost(3,1),30);
 assert.equal(R.woodCost('slot',0),30);
 assert.equal(R.materialDrop('cook',4,rng).quantity,2);
 assert.equal(rolls.length,0);
 assert.deepEqual([3,5,8].map(n=>R.cost(n,2)),[20,40,60]);
});
test('tiers scale current recovery and opt in separately for each resource',()=>{
 assert.equal(R.recovery?.(80,2,false),96);
 assert.equal(R.recovery(125,3,false),175);
 assert.equal(R.recovery(80,2,true),88);
 assert.equal(R.recovery(125,3,true),150);
 assert.equal(R.select('health',{life2:3},{}),null);
 assert.equal(R.select('health',{life2:3,life3:1},{healthTiers:[3,2]}),3);
 assert.equal(R.select('mana',{energy2:3},{manaTiers:[1,2]}),2);
});
test('personal milestones do not inherit facility caps or stack',()=>{
 assert.deepEqual([4,5,6,7,9,10].map(l=>R.percent?.('cook',l)),[0,3,3,5,5,8]);
 assert.deepEqual([4,5,6,7,9,10].map(l=>R.percent('carpenter',l)),[0,2,2,4,4,6]);
});
test('six stable virtual potion identities preserve the two common IDs',()=>{
 const catalog=require('../item-catalog.js');
 assert.deepEqual(catalog.potionVariants?.map(v=>v.id),['potion','mana-potion','potion-2','mana-potion-2','potion-3','mana-potion-3']);
 assert.equal(catalog.potionVariants[4].stock,'life3');
});

test('commission follows actual batch receipts without rounding each unit or paying the buyer',()=>{
 assert.deepEqual([...R.commissions(383,3,'a',[{producer:'b',sold:1},{producer:'c',sold:2}])],[['b',63],['c',128]]);
 assert.deepEqual([...R.commissions(30000,3,'a',[{producer:'b',sold:2},{producer:'a',sold:1}])],[['b',10000]]);
 assert.deepEqual([...R.commissions(1,1,'a',[{producer:'b',sold:1}])],[]);
});
