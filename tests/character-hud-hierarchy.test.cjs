'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const hierarchy=require('../hierarchy-system.js');
function load(){const nodes=new Map();function node(id){if(!nodes.has(id))nodes.set(id,{textContent:'',title:'',style:{},dataset:{},attrs:{},setAttribute(k,v){this.attrs[k]=v},closest(){return this}});return nodes.get(id)}
 const doc={readyState:'loading',addEventListener(){},getElementById:node,createElement(){return {getContext(){return {measureText(){return {width:100}}}}}}};const window={};vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../character-hud.js'),'utf8'),{window,document:doc,MareHierarchy:hierarchy});return {api:window.MareCharacterHUD,node};}
const values={name:'Bento',hp:25,maxHP:100,energy:50,maxEnergy:100,xp:10,neededXP:100};
test('updating a closed poster shows the current amount without allocating a measurement canvas',()=>{
 const doc={readyState:'loading',addEventListener(){},getElementById:load().node,createElement(){assert.fail('closed poster should not need a canvas')}};
 const window={};
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../character-hud.js'),'utf8'),{window,document:doc,MareHierarchy:hierarchy});
 for(const bounty of [535504,535504,1436419]){
  window.MareCharacterHUD.update({...values,bounty});
  assert.equal(doc.getElementById('wantedBounty').textContent,bounty===535504?'535.504':'1.436.419');
 }
});
test('all canonical ranks show exact title, faction artwork and official emblem',()=>{const {api,node}=load();for(const [faction,titles] of Object.entries(hierarchy.titles))titles.forEach((title,index)=>{api.update({...values,factionId:faction,hierarchyTier:index+1});assert.equal(node('hudHierarchyTitle').textContent,title);assert.equal(node('hudFactionEmblem').attrs.src,'assets/ui/faction-emblems/'+faction+'.png');assert.equal(node('hudRankArt').attrs.src,hierarchy.art(faction,index+1).plaque);assert.equal(node('hudHierarchyTier').textContent,String(index+1));assert.equal(node('hudRankInsignia').dataset.rankArt,faction+':'+(index+1));});});
test('missing Bounty has a placeholder and live resources retain their values',()=>{const {api,node}=load();node('wantedBounty').textContent='0';api.update(values);assert.equal(node('wantedBounty').textContent,'—');assert.equal(node('miniHP').attrs['aria-valuenow'],'25');assert.equal(node('wantedName').textContent,'Bento');});
test('unavailable rank does not invent a title or request an invalid asset',()=>{const {api,node}=load();api.update({...values,factionId:'pirate',hierarchyTier:1});api.update({...values,factionId:'unknown',hierarchyTier:42});assert.equal(node('hudHierarchyTitle').textContent,'');assert.equal(node('hudRankArt').hidden,true);});
