const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),acorn=require('acorn');
const source=fs.readFileSync(require.resolve('../game.js'),'utf8');
const declarations=new Map();let configure;
function visit(node){
 if(!node||typeof node!=='object')return;
 if(node.type==='FunctionDeclaration')declarations.set(node.id.name,source.slice(node.start,node.end));
 if(node.type==='CallExpression'&&node.callee?.object?.name==='MarePlayerHub'&&node.callee?.property?.name==='configure')configure=source.slice(node.start,node.end);
 for(const value of Object.values(node))if(Array.isArray(value))value.forEach(visit);else if(value&&typeof value==='object')visit(value);
}
visit(acorn.parse(source,{ecmaVersion:'latest'}));
function fixture({online=false,failStorage=false}={}){
 const records=new Map(),commands=[];let options;
 const ctx=vm.createContext({game:{characterId:'owner',preferences:{profileBanner:'ocean',hideItems:true}},ONLINE_GAME:online?{}:null,
  suppressSave:false,saveWriter:{owner:true},DEV_ACTIVE:false,STORAGE_KEY:'fixture-save',
  $:()=>({style:{}}),toast:()=>{},localStorage:{setItem:(key,value)=>{if(failStorage)throw Error('disk full');records.set(key,value);}},
  MarePlayerHub:{configure:config=>{options=config;}},drawProfilePortrait:()=>{},currentPanel:'myprofile',renderPanel:()=>{}
 });
 ctx.observeAchievements=()=>ctx.game;
 ctx.onlineItemCommand=async(action,payload)=>{commands.push({action,payload});ctx.game={...ctx.game,preferences:{...ctx.game.preferences,...payload}};return true;};
 for(const name of ['saveGame','setProfileBanner'])if(declarations.has(name))vm.runInContext(declarations.get(name),ctx);
 vm.runInContext(configure,ctx);
 const select=id=>(options.setProfileBanner||(()=>Promise.resolve(false)))(id);
 return {ctx,select,records,commands};
}
test('the profile selector persists a supported offline banner without changing other preferences',async()=>{
 const f=fixture();
 assert.equal(await f.select('forest'),true);
 assert.equal(f.ctx.game.preferences.profileBanner,'forest');
 assert.equal(f.ctx.game.preferences.hideItems,true);
 assert.equal(JSON.parse(f.records.get('fixture-save')).preferences.profileBanner,'forest');
});
test('a failed offline save rolls the visible choice back',async()=>{
 const f=fixture({failStorage:true});
 assert.equal(await f.select('ember'),false);
 assert.equal(f.ctx.game.preferences.profileBanner,'ocean');
 assert.equal(f.ctx.game.preferences.hideItems,true);
});
test('online selection uses the existing preference command and ignores unsupported banner values',async()=>{
 const f=fixture({online:true});
 assert.equal(await f.select('ember'),true);
 assert.equal(f.ctx.game.preferences.profileBanner,'ember');
 assert.equal(await f.select('url(javascript:alert(1))'),false);
 assert.equal(f.commands.length,1);
 assert.equal(f.commands[0].action,'profile.preferences');
 assert.equal(f.commands[0].payload.profileBanner,'ember');
 assert.equal(f.records.size,0);
});
test('a late confirmation cannot report a banner saved for a different character',async()=>{
 const f=fixture({online:true});let finish;
 f.ctx.onlineItemCommand=()=>new Promise(resolve=>{finish=resolve;});
 const pending=f.select('forest');
 f.ctx.game={characterId:'other',preferences:{profileBanner:'ocean'}};
 finish?.(true);
 assert.equal(await pending,false);
 assert.equal(f.ctx.game.preferences.profileBanner,'ocean');
});
