'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
function talentScope(){
 const scope={MareAchievements:{}};
 for(const file of ['ultimate-system.js','talent-system.js','talent-ui.js'])
  new Function('globalThis','module','require',fs.readFileSync(path.join(root,file),'utf8'))(scope,undefined,undefined);
 return scope;
}
test('different talent effects have different icons; same effect units retain one identity',()=>{
 const scope=talentScope(),nodes=Object.values(scope.MareTalentUI.TALENT_TREE_CONFIG).flatMap(tree=>tree.nodes),common=nodes.filter(node=>node.kind==='common');
 assert.equal(common.length,105);assert.equal(nodes.length,147);
 const icon=stat=>common.find(node=>node.stat===stat)?.icon;
 for(const [a,b] of [['speed','moveSpeed'],['speed','evasion'],['maxHP','lifesteal'],['maxHP','healthRegen'],['crit','accuracy'],['crit','critDamage'],['range','accuracy'],['elemental','energyRegen'],['elemental','magicPen'],['elemental','maxEnergy'],['elemental','aoe'],['maxEnergy','energyEfficiency'],['defense','mitigation'],['defense','shieldBonus'],['physical','penetration'],['maxHP','healing']]){
  assert.ok(icon(a)&&icon(b),'Both effects exist: '+a+' and '+b);
  assert.notEqual(icon(a),icon(b),'Different effects share art: '+a+' and '+b);
 }
 for(const [a,b] of [['maxHP','hpPct'],['defense','defPct'],['maxEnergy','energyPct'],['healing','healingPct']])assert.equal(icon(a),icon(b),'Same effect unit aliases: '+a+' and '+b);
 const special=nodes.filter(node=>node.kind!=='common');assert.equal(special.length,42);assert.equal(new Set(special.map(node=>node.icon)).size,42);
 for(const node of nodes){
  const asset=path.join(root,node.icon.split('?')[0]);assert.ok(fs.existsSync(asset),'Missing talent art: '+node.icon);
  const bytes=fs.readFileSync(asset);assert.equal(bytes.subarray(1,4).toString(),'PNG','Talent art must be PNG: '+node.id);
 }
});
