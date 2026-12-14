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
 assert.equal(common.length,106);assert.equal(nodes.length,148);
 assert.ok(common.some(node=>node.id==='gunner-2-5'&&node.stat==='lifesteal'),'Gunner sustain remains a separate canonical talent');
 const icon=stat=>common.find(node=>node.stat===stat)?.icon;
 for(const [a,b] of [['speed','moveSpeed'],['speed','evasion'],['maxHP','lifesteal'],['maxHP','healthRegen'],['crit','accuracy'],['crit','critDamage'],['range','accuracy'],['elemental','energyRegen'],['elemental','magicPen'],['elemental','maxEnergy'],['elemental','aoe'],['maxEnergy','energyEfficiency'],['defense','mitigation'],['defense','shieldBonus'],['physical','penetration'],['maxHP','healing']]){
  assert.ok(icon(a)&&icon(b),'Both effects exist: '+a+' and '+b);
  assert.notEqual(icon(a),icon(b),'Different effects share art: '+a+' and '+b);
 }
 for(const [a,b] of [['maxHP','hpPct'],['defense','defPct'],['maxEnergy','energyPct'],['healing','healingPct']])assert.equal(icon(a),icon(b),'Same effect unit aliases: '+a+' and '+b);
 const special=nodes.filter(node=>node.kind!=='common');assert.equal(special.length,42);assert.equal(new Set(special.map(node=>node.icon)).size,42);
 for(const node of nodes){
  const asset=path.join(root,node.icon.split('?')[0]);assert.ok(fs.existsSync(asset),'Missing talent art: '+node.icon);
  const bytes=fs.readFileSync(asset);assert.equal(bytes.toString('ascii',0,4),'RIFF','Talent art must decode from WebP: '+node.id);assert.equal(bytes.toString('ascii',8,12),'WEBP',node.id);
 }
});

function inventoryRenderedSources(source){
 const from=source.indexOf("  function inventoryIcon(name){"),to=source.indexOf("  function inventoryHeading",from);
 const fromRows=source.indexOf("  function inventoryItemStatRows(item){"),toRows=source.indexOf("  function inventoryComparisonData",fromRows);
 if(from<0||to<0||fromRows<0||toRows<0)throw Error("Inventory functions missing");
 const fixture={attributes:{strength:1,dexterity:2,vitality:3,intelligence:4,spirit:5},crit:.1,energy:20,attackSpeedPercent:.2,critDamage:.5,attack:10,defense:9,hp:100};
 const names={strength:"Força",dexterity:"Destreza",vitality:"Vitalidade",intelligence:"Inteligência",spirit:"Espírito",energy:"Energia",attackSpeedPercent:"Velocidade de ataque",critDamage:"Dano crítico"};
 const run=new Function("itemStats","itemPower","MareForge","MareUI","fmt",source.slice(from,to)+"\n"+source.slice(fromRows,toRows)+"\nreturn inventoryItemStatRows({});");
 const html=run(()=>fixture,()=>123,{names},{inventoryNumericRows:rows=>rows},String),paths={};
 for(const m of html.matchAll(/data-item-stat="([^"]+)"[\s\S]*?<img\b[^>]*\bsrc="([^"]+)"/g))paths[m[1]]=m[2];
 return{html,paths};
}
test('inventory gives life, vitality and every combat statistic a distinct identity',()=>{
 const result=inventoryRenderedSources(fs.readFileSync(path.join(root,'game.js'),'utf8'));
 assert.equal(Object.keys(result.paths).length,13);
 assert.equal(new Set(Object.values(result.paths)).size,13,'different statistics must not share an icon');
 assert.notEqual(result.paths.hp,result.paths.vitality);
 for(const source of Object.values(result.paths))assert.ok(fs.existsSync(path.join(root,source.split('?')[0])),source);
});
