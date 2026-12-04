'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const T=require('../talent-system.js'),UI=require('../talent-ui.js');
const game=classId=>T.migrate({classId,level:100,achievements:{},talentVersion:2,talentBuilds:{}});
for(const id of Object.keys(T.trees)){
 const g=game(id),tree=T.getTree(id),draft=T.empty(),before=JSON.stringify(g),all=UI.configFor(g,draft);
 assert.equal(all.nodes.length,21);assert(UI.WIDTH<1000);assert(UI.HEIGHT<1380);
 for(const n of all.nodes){assert(n.x-95>=0&&n.x+95<=UI.WIDTH,n.id);assert(n.y-48>=0&&n.y+116<UI.HEIGHT,n.id);assert(fs.existsSync(n.icon));const m=UI.detailsFor(g,draft,n.id);assert.equal(m.rank,0);assert.equal(m.savedRank,0);assert.equal(m.changed,false);assert.equal(m.plan.ok,T.invest(g,draft,n.id).ok);assert(m.requirements.length>0);}
 for(const branch of tree.branches)for(const n of branch.nodes){
  draft.nodes[n.id]=5;const m=UI.detailsFor(g,draft,n.id);
  assert.equal(m.rank,5);assert.equal(m.savedRank,0);assert.equal(m.changed,true);
  assert.equal(m.bonus,UI.bonusText(n,5));assert.equal(m.plan.ok,T.invest(g,draft,n.id).ok);
 }
 assert.equal(JSON.stringify(g),before,'detail inspection must not mutate player');
}
const g=game('sword'),build={nodes:{'sword-1-0':10,'sword-1-1':10},keystone:'parry',ultimate:null};g.talentBuilds.sword=structuredClone(build);
const max=UI.detailsFor(g,build,'sword-1-1');assert.equal(max.bonus,'+3% Esquiva');assert.equal(max.savedBonus,'+3% Esquiva');assert(max.max);assert(!max.changed);
const exclusive=UI.detailsFor(g,build,'parry');assert.equal(exclusive.bonus,'Passiva ativa');assert(exclusive.description.includes('12%'));assert(!exclusive.bonus.includes('Esquiva'));
const draft=structuredClone(build);draft.nodes['sword-1-1']=9;assert.equal(UI.detailsFor(g,draft,'sword-1-1').bonus,'+2,7% Esquiva');
assert.equal(UI.detailsFor(g,build,'unknown'),null);
const min=UI.detailsFor(game('sword'),T.empty(),'sword-0-0');assert.equal(min.bonus,'+0% Chance crítica');

// The approved desktop overview must remain readable without zooming while
// keeping every real talent and its click target inside the tree viewport.
const frame=UI.presentation(925,655),fit=UI.overview(925,655,frame);
assert(frame.iconSize*fit.s>=52&&frame.iconSize*fit.s<=58,'desktop medallions retain the approved readable size');
assert(frame.labelFont*fit.s>=14,'desktop labels remain readable at the initial fit');
for(const id of Object.keys(T.trees)){
 const cfg=UI.configFor(game(id),T.empty(),frame);
 assert.equal(cfg.nodes.length,21);
 for(const n of cfg.nodes){
  const bottom=n.y+frame.labelOffset+(n.kind==='common'?frame.labelLines:frame.specialLabelLines)*frame.labelLine;
  assert(fit.y+(n.y-frame.iconSize/2)*fit.s>=0&&fit.y+bottom*fit.s<=655,'desktop node and full label fit: '+n.id);
  for(const next of cfg.nodes.filter(other=>other.x===n.x&&other.y>n.y))assert(bottom<next.y-frame.iconSize/2,'readable labels cannot overlap another medallion: '+n.id);
  assert.equal(UI.hitTest(cfg,n.x,n.y)?.id,n.id);
 }
}
const headerGame=game('gunner');headerGame.talentLegacyBudget=8;headerGame.talentBuilds.gunner={nodes:{'gunner-2-0':1},keystone:null,ultimate:null};
const headerDraft={nodes:{'gunner-2-0':3},keystone:null,ultimate:null},beforeHeader=JSON.stringify(headerGame);
const html=UI.render({game:headerGame,draft:headerDraft,selected:'gunner-2-0',message:'',escapeHTML:v=>String(v),canReset:true});
assert.match(html,/data-talent-invested>3 PT<\/strong>/,'header reports investments from the current preview');
assert.match(html,/data-talent-points>5 PT<\/strong>/,'header keeps the real unspent budget');
assert.match(html,/1\/2 ramos utilizados/);
assert.match(html,/1 PT confirmados · 2 por confirmar/);
assert.deepEqual(UI.detailsFor(headerGame,headerDraft,'gunner-2-0').nextRequirement,{level:5,max:10});
assert.equal(JSON.stringify(headerGame),beforeHeader,'header and progress inspection must not persist the preview');
console.log('Talent HD: seven classes, tight bounds, unchanged 21-node catalogs, true total bonuses, canonical exclusive descriptions, eligibility and pure inspection passed.');
