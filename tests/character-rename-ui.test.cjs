const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require.resolve('../game.js'),'utf8');
function extract(name){
 const start=new RegExp('  (?:async )?function '+name+'\\(').exec(source);
 assert.ok(start,name+' exists');
 const next=source.slice(start.index+start[0].length).search(/\n  (?:async )?function /);
 return source.slice(start.index,start.index+start[0].length+next);
}
function fixture(command){
 const calls=[],messages=[],forms=[];
 const box={nicknameDraft:{name:'Novo Nick',error:''},nicknameBusy:false,game:{name:'Nome Atual'},currentPanel:'kairoseki',
  ONLINE_GAME:{available:true,controlled:true,busy:false,pending:null,command:async(...args)=>{calls.push(args);return command?.(...args);}},
  kairosekiStatus:()=>({balance:10n,prices:{'change-name':5}}),renderKairosekiStore:()=>forms.push('render'),
  syncOnlineGame(){},toast:text=>messages.push(text),MareOnlineGameUI:{message:e=>e.code},
  nameSegmenter:new Intl.Segmenter('pt-BR',{granularity:'grapheme'}),
  showConfirmation:(...args)=>box.confirmation=args};
 vm.runInNewContext(extract('requestNicknameChange')+'\n'+extract('renameCharacter')+'\nglobalThis.request=requestNicknameChange;globalThis.rename=renameCharacter;',box);
 return {box,calls,messages,forms};
}
test('nickname entry confirms the name and five Kairoseki before dispatch and ignores duplicate acceptance',async()=>{
 let resolve;
 const f=fixture(()=>new Promise(done=>{resolve=done;}));
 f.box.request('  Novo Nick  ');
 assert.equal(f.calls.length,0);
 assert.match(f.box.confirmation[1],/Novo Nick/);
 assert.match(f.box.confirmation[1],/5 Kairoseki/);
 const first=f.box.confirmation[2](),second=f.box.rename('Novo Nick');
 assert.equal(f.calls.length,1);
 assert.deepEqual(JSON.parse(JSON.stringify(f.calls[0])),['profile.rename',{name:'Novo Nick'}]);
 resolve({});await Promise.all([first,second]);
 assert.equal(f.box.nicknameDraft,null);
 assert.match(f.messages[0],/alterado/);
});
test('invalid or unchanged nicknames cannot open a purchase confirmation',()=>{
 for(const name of [' ','nome atual','1234567890123','<script>']){
  const f=fixture();f.box.request(name);
  assert.equal(f.box.confirmation,undefined);
  assert.equal(f.calls.length,0);
  assert.ok(f.box.nicknameDraft.error);
 }
});
test('a refused rename retains the draft and shows the rejection without a success message',async()=>{
 const f=fixture(()=>Promise.reject({code:'character_name_taken'}));
 await f.box.rename('Novo Nick');
 assert.equal(f.box.nicknameDraft.name,'Novo Nick');
 assert.match(f.box.nicknameDraft.error,/já está em uso/);
 assert.equal(f.messages.length,0);
 assert.equal(f.box.nicknameBusy,false);
});
