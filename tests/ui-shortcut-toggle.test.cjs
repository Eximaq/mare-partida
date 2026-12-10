'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'../game.js'),'utf8');
const start=source.indexOf("  window.addEventListener('keydown',(e)=>{"),end=source.indexOf("  window.addEventListener('keyup'",start);
assert(start>=0&&end>start);

// Exercise the production keyboard dispatcher. Its rendering callbacks are the
// boundary under test: callers must choose close versus open without redoing UI.
function fixture(){
  const calls=[],elements=new Map();let handler,confirmation=false,minimized=false;
  const element=(tagName='BUTTON')=>({tagName,isContentEditable:false,closest:()=>null,matches:()=>false,
    classList:{contains:()=>true,add(){},remove(){},toggle(){}},setAttribute(){},focus(){},querySelectorAll:()=>[],contains:()=>false});
  const active=element('BODY');
  const box={cobyDialog:{open:false},cobyTrigger:element(),DEV_ACTIVE:false,paperDollDebug:false,
    MareDev:{ENABLED:true},game:{},session:{},scene:'lobby',currentPanel:null,autoPlay:false,
    guide:{minimized:()=>minimized},keys:new Set(),hudApp:{hasAttribute:()=>false},
    $:id=>{if(!elements.has(id))elements.set(id,element());return elements.get(id);},
    window:{addEventListener:(event,fn)=>{if(event==='keydown')handler=fn;}},
    document:{activeElement:active,querySelector:()=>confirmation?{}:null},
    openPanel:panel=>{calls.push(['open',panel]);if(panel==='modes')box.modeMenu=!box.modeMenu;else box.currentPanel=panel;},
    closePanel:()=>{calls.push(['close',box.currentPanel]);box.currentPanel=null;},
    toggleCharacterMenu:()=>{calls.push(['character']);box.characterMenu=!box.characterMenu;},
    toggleFloating:kind=>{calls.push(['floating',kind]);box[kind]=!box[kind];},
    saveChatState:()=>calls.push(['save-chat']),closeCharacterMenu(){},closeModesMenu(){},closeCaptainMenu(){},
  };
  vm.runInNewContext(source.slice(start,end),box);
  return {box,calls,active,modal:value=>{confirmation=value;},minimize:value=>{minimized=value;},
    press(key,extra={}){const event={key,target:active,preventDefault(){this.defaultPrevented=true;},...extra};handler(event);return event;}};
}

test('panel shortcuts open their destination, close the same panel and replace a different one',()=>{
  for(const [key,panel] of [['i','inventory'],['c','contracts'],['f','utilities'],['F8','dev']]){
    const f=fixture();f.press(key);assert.equal(f.box.currentPanel,panel);
    f.press(key);assert.equal(f.box.currentPanel,null,key+' closes its own panel');
    assert.deepEqual(f.calls,[['open',panel],['close',panel]],'second press must not reopen or reset the panel');
    f.box.currentPanel='market';f.press(key);assert.equal(f.box.currentPanel,panel);
  }
});

test('menus and floating windows retain toggle behavior and Character can close its selected page',()=>{
  for(const [key,state] of [['m','modeMenu'],['p','characterMenu'],['l','chat'],['o','expedition']]){
    const f=fixture();f.press(key);assert.equal(f.box[state],true);f.press(key);assert.equal(f.box[state],false);
  }
  const f=fixture();f.box.currentPanel='character';f.press('p');assert.equal(f.box.currentPanel,null);assert.equal(f.box.characterMenu,undefined);
  f.box.currentPanel='inventory';f.press('p');assert.equal(f.box.currentPanel,null);assert.equal(f.box.characterMenu,true);
});

test('UI shortcuts ignore held keys, browser modifiers, handled events and confirmation dialogs',()=>{
  for(const key of ['i','m','f','c','p','l','o','F8']){
    for(const extra of [{repeat:true},{ctrlKey:true},{altKey:true},{metaKey:true},{defaultPrevented:true},{isComposing:true}]){
      const f=fixture();f.press(key,extra);assert.deepEqual(f.calls,[],key+' '+JSON.stringify(extra));
    }
    const f=fixture();f.modal(true);f.press(key);assert.deepEqual(f.calls,[],key+' cannot operate behind a confirmation');
  }
});

test('typing and minimized HUD preserve text input and uppercase shortcuts keep the existing binding',()=>{
  for(const key of ['i','m','f','c','p','l','o','F8'])for(const [tag,editable] of [['INPUT',false],['TEXTAREA',false],['SELECT',false],['DIV',true]]){
    const f=fixture();Object.assign(f.active,{tagName:tag,isContentEditable:editable});f.press(key);assert.deepEqual(f.calls,[]);
  }
  for(const key of ['i','m','f','c','p','l','o']){const f=fixture();f.minimize(true);f.press(key);assert.deepEqual(f.calls,[]);}
  const upper=fixture();upper.press('C',{shiftKey:true});assert.equal(upper.box.currentPanel,'contracts');upper.press('C',{shiftKey:true});assert.equal(upper.box.currentPanel,null);
  const regular=fixture();regular.box.MareDev.ENABLED=false;regular.press('F8');assert.deepEqual(regular.calls,[]);
});
