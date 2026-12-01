'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const source=fs.readFileSync(require.resolve('../player-hub.js'),'utf8');
async function open(rows){
 const older={id:'older',type:'update',title:'Antiga',date:'19/11/2026'};
 const session={data:{character:{id:'qa'}},api:async()=>({updates:[{...older,publishedAt:'2026-11-19T15:00:00Z'}, {...rows[0],publishedAt:'2026-12-'+rows[0].date.slice(0,2)+'T14:00:00Z'}],nextCursor:'older'})};
 const root={URL,URLSearchParams,MareGameSession:session,localStorage:{getItem:()=>null},document:{baseURI:'https://beta.invalid/game',documentElement:{hasAttribute:()=>false},querySelector:()=>null,addEventListener(){}},fetch:async()=>({ok:true,json:async()=>[older,...rows,{id:'f',type:'event',title:'Festival do porto'}]})};
 vm.runInNewContext(source,root);
 const render=()=>root.MarePlayerHub.render('journal',{online:true,game:{}});
 render();await new Promise(setImmediate);return render();
}
test('only five unique patches appear, newest first, while events stay visible',async()=>{
 const rows=Array.from({length:6},(_,i)=>({id:'p'+i,type:'update',title:'Nota '+i,date:'0'+(6-i)+'/12/2026'}));
 const html=await open(rows.slice(1));
 assert.equal((html.match(/>ATUALIZAÇÃO</g)||[]).length,5);
 assert.ok(html.includes('Nota 5'));assert.ok(!html.includes('Antiga'));assert.ok(html.includes('Festival do porto'));
 const next=await open(rows);
 assert.equal((next.match(/>ATUALIZAÇÃO</g)||[]).length,5);
 assert.doesNotMatch(next,/Nota 5|Antiga|Carregar mais atualizações/);
 for(let i=1;i<5;i++)assert.ok(next.indexOf('Nota '+(i-1))<next.indexOf('Nota '+i));
});
