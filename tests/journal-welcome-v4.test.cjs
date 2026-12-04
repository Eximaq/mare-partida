'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const vm=require('node:vm');
const source=readFileSync(require.resolve('../player-hub.js'),'utf8');
function client(storage,id){
 const events={};
 const env={localStorage:storage,MareGameSession:{data:{character:{id}}},document:{addEventListener:(name,fn)=>events[name]=fn},console};
 vm.runInNewContext(source,env);
 return {hub:env.MarePlayerHub,events};
}
test('welcome can be silenced for one character without hiding the journal or affecting another player',()=>{
 const data=new Map(),storage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
 const {hub,events}=client(storage,'first');
 assert.equal(hub.welcomeHidden('first'),false);
 hub.selectJournalPage('welcome');
 const html=hub.render('journal',{game:{},online:true});
 for(const word of ['Bem-vindo','Atualizações','Oferta indisponível','Kairoseki','Não mostrar novamente'])assert.ok(html.includes(word),word);
 events.change({target:{matches:s=>s==='[data-journal-optout]',checked:true}});
 assert.equal(client(storage,'first').hub.welcomeHidden('first'),true);
 assert.equal(client(storage,'other').hub.welcomeHidden('other'),false);
 assert.match(hub.render('journal',{game:{},online:true}),/data-journal-optout checked/);
 events.change({target:{matches:s=>s==='[data-journal-optout]',checked:false}});
 assert.equal(hub.welcomeHidden('first'),false);
});
