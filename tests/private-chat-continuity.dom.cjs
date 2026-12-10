'use strict';
const assert = require('node:assert/strict');
const {test} = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const {JSDOM} = require('jsdom');
const source = fs.readFileSync(path.join(__dirname, '..', 'social-ui.js'), 'utf8');
const settle = () => new Promise(resolve => setImmediate(resolve));

function client() {
  const dom = new JSDOM('<div id="app"><div id="dialogBody"></div><section id="floatingChat" class="hud-open"><nav class="chat-tabs"><button data-chat-channel="all" aria-pressed="true">Geral</button></nav><div id="gameLog"></div><form id="chatForm"><input id="chatInput" maxlength="140" aria-label="Mensagem para todos" placeholder="Mensagem para todos…"><button type="submit">Enviar</button></form></section></div>', {runScripts:'outside-only',pretendToBeVisual:true,url:'https://kaizoku.test/'});
  const {window} = dom, doc = window.document, chat = doc.getElementById('floatingChat');
  window.HTMLElement.prototype.scrollIntoView = function() {};
  Object.defineProperties(window.HTMLElement.prototype,{
    scrollHeight:{configurable:true,get(){return this.classList.contains('social-chat-log')?1000:0;}},
    clientHeight:{configurable:true,get(){return this.classList.contains('social-chat-log')?150:0;}},
  });
  const bar = chat.querySelector('.chat-tabs'), input = doc.getElementById('chatInput');
  let channel = 'all', owner = 'self';
  // mountPortChat owns the shared input first. Its existing listener clears it
  // when the channel category changes, before Social's bubbling listener runs.
  bar.addEventListener('click', e => {
    const tab = e.target.closest('button'); if (!tab) return;
    const next = tab.dataset.chatChannel || 'private';
    if (next !== channel) input.value = '';
    channel = next;
  });
  const people = Object.fromEntries(['a','b'].map(id => [id,{id,name:id === 'a'?'Navegante Ana':'Navegante Bruno',level:24,classId:'swordsman',factionId:'pirate',online:true,actions:{message:null,party:null,crew:'crew_not_joined'},equipment:{}}]));
  const message = (id,senderId,body='Mensagem '+id) => ({id:String(id),senderId,body,sentAt:'2026-12-10T14:15:00Z',replyTo:null,mentionTarget:false});
  const records = {a:[message(11,'a'),message(12,'self')],b:[message(21,'b')]};
  const commands = [], reads = [];
  let hasOlder = false, pendingSend = null, heldRead = null;
  window.eval(source);
  const ui = window.MareSocialUI.create({body:doc.getElementById('dialogBody'),chat,available:()=>true,canWrite:()=>true,selfId:()=>owner,selfName:()=> 'Capitão',
    className:()=> 'Espadachim',faction:()=> 'Pirata',identity:(_,name)=>name,draw(){},alert(){},mailReceived(){},chatObscured:()=>false,
    openChat(){chat.classList.add('hud-open');},
    read:async query => {
      reads.push(query);
      if (query.view === 'messages') {
        const all = records[query.target];
        const data={character:people[query.target],messages:query.before?all.filter(m=>+m.id<+query.before):query.after?all.filter(m=>+m.id>+query.after):[...all],hasMore:hasOlder};
        if(heldRead?.view===query.view)await heldRead.pending;
        return data;
      }
      if (query.view === 'contacts') {
        const data={friends:Object.values(people),matches:[],incoming:[],outgoing:[],blocked:[],conversations:Object.values(people).map(character=>({character,lastMessage:records[character.id].at(-1),unread:0}))};
        if(heldRead?.view===query.view)await heldRead.pending;
        return data;
      }
      return {};
    },
    command:async (action,payload) => {commands.push({action,payload});if(action==='message.send'&&pendingSend)await pendingSend;return {};},
  });
  return {dom,doc,ui,input,people,records,commands,reads,message,
    async open(id){ui.openContact(people[id],'private');await settle();},
    async refresh(){ui.chatOpened();await settle();},
    click(selector){doc.querySelector(selector).click();},
    owner(value){owner=value;}, older(value){hasOlder=value;},
    holdSend(){let resolve;pendingSend=new Promise(done=>resolve=done);return ()=>{pendingSend=null;resolve();};},
    holdRead(view){let resolve;heldRead={view,pending:new Promise(done=>resolve=done)};return ()=>{heldRead=null;resolve();};},
  };
}

test('incoming messages preserve a focused reply control and the reader position', async t => {
  const c=client();t.after(()=>c.dom.window.close());await c.open('a');
  const log=c.doc.querySelector('.social-chat-log');
  Object.defineProperties(log,{scrollHeight:{get:()=>1000},clientHeight:{get:()=>150}});log.scrollTop=220;
  const reply=c.doc.querySelector('[data-social-action="private-reply"][data-social-id="11"]');reply.focus();
  c.records.a.push(c.message(13,'a','Chegou outra mensagem'));await c.refresh();
  assert.equal(c.doc.activeElement,reply,'new messages must not drop keyboard focus from the message being read');
  assert.equal(c.doc.querySelector('.social-chat-log'),log,'the actual scroll region remains mounted');
  assert.equal(log.scrollTop,220,'receiving a message must not force the reader to the bottom');
  assert.equal(c.doc.querySelectorAll('[data-private-message="13"]').length,1);
});

test('switching private contacts and public channels preserves each draft, reply and reading position', async t => {
  const c=client();t.after(()=>c.dom.window.close());await c.open('a');
  c.click('[data-social-action="private-reply"][data-social-id="11"]');
  c.input.value='Volto para a ilha depois';c.input.setSelectionRange(5,9);
  const log=c.doc.querySelector('.social-chat-log');Object.defineProperties(log,{scrollHeight:{get:()=>1000},clientHeight:{get:()=>150}});log.scrollTop=170;
  await c.open('b');c.input.value='Aguarde no porto';
  c.click('[data-private-tab="a"]');await settle();
  assert.equal(c.input.value,'Volto para a ilha depois');
  assert.equal(c.input.selectionStart,5);assert.equal(c.input.selectionEnd,9);
  assert.match(c.doc.querySelector('.port-chat-draft').textContent,/Mensagem 11/);
  assert.equal(c.doc.querySelector('.social-chat-log').scrollTop,170);
  c.click('[data-chat-channel="all"]');await settle();
  c.input.value='Mensagem pública';c.click('[data-private-tab="a"]');await settle();
  assert.equal(c.input.value,'Volto para a ilha depois','public listener clearing the shared field must not erase a private draft');
  c.click('[data-private-tab="b"]');await settle();assert.equal(c.input.value,'Aguarde no porto');
  assert.equal(c.doc.querySelector('.port-chat-draft').hidden,true,'a reply to another contact must not carry over');
});

test('older pages keep existing message controls and do not duplicate the boundary message', async t => {
  const c=client();t.after(()=>c.dom.window.close());c.older(true);await c.open('a');
  const row=c.doc.querySelector('[data-private-message="11"]');
  c.records.a.unshift(c.message(10,'a','Antes da conversa'));c.older(false);
  c.click('[data-social-action="private-more"]');await settle();
  assert.equal(c.doc.querySelector('[data-private-message="11"]'),row);
  assert.deepEqual([...c.doc.querySelectorAll('[data-private-message]')].map(x=>x.dataset.privateMessage),['10','11','12']);
  assert.equal(c.doc.querySelector('[data-social-action="private-more"]'),null);
});

test('a send confirmed after switching contacts clears only the sent draft', async t => {
  const c=client();t.after(()=>c.dom.window.close());await c.open('a');
  c.input.value='Encontro combinado';const release=c.holdSend();c.ui.submitChat();await settle();
  await c.open('b');c.input.value='Meu rascunho do Bruno';release();await settle();
  assert.equal(c.input.value,'Meu rascunho do Bruno');
  await c.open('a');assert.equal(c.input.value,'','a confirmed send must not return as an unsent draft');
  assert.deepEqual(JSON.parse(JSON.stringify(c.commands.filter(x=>x.action==='message.send').map(x=>x.payload))),[{targetId:'a',body:'Encontro combinado'}]);
});

test('switching characters never restores the previous character private draft or cached messages', async t => {
  const c=client();t.after(()=>c.dom.window.close());await c.open('a');c.input.value='Conversa do personagem anterior';
  await c.open('b');c.owner('different');c.records.a=[c.message(31,'a','Conversa nova')];await c.open('a');
  assert.equal(c.input.value,'');
  assert.deepEqual([...c.doc.querySelectorAll('[data-private-message]')].map(x=>x.dataset.privateMessage),['31']);
});

test('a late response from the previous character leaves the new conversation open and private', async t => {
  const c=client();t.after(()=>c.dom.window.close());await c.open('a');
  c.input.value='Rascunho do personagem anterior';
  const release=c.holdRead('messages');c.ui.chatOpened();await settle();
  c.owner('different');c.records.b=[c.message(42,'b','Conversa do personagem atual')];await c.open('b');
  release();await settle();await settle();
  assert.equal(c.doc.querySelector('.social-thread').hidden,false,'an obsolete response must not close the new private conversation');
  assert.match(c.doc.querySelector('.private-chat-person').textContent,/Navegante Bruno/);
  assert.equal(c.input.value,'');
  assert.deepEqual([...c.doc.querySelectorAll('[data-private-message]')].map(x=>x.dataset.privateMessage),['42']);
});

test('a late inbox response cannot restore the previous character conversation tabs', async t => {
  const c=client();t.after(()=>c.dom.window.close());
  const release=c.holdRead('contacts');c.ui.chatOpened();await settle();
  c.owner('different');await c.open('a');release();await settle();
  assert.deepEqual([...c.doc.querySelectorAll('[data-private-tab]')].map(x=>x.dataset.privateTab),['a']);
});
