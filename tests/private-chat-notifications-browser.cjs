'use strict';
// Exercise the real Social and chat presenters; only the network boundary is a fixture.
const assert=require('node:assert/strict');
const path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
const selfId='11111111-1111-4111-8111-111111111111';
const peer={id:'22222222-2222-4222-8222-222222222222',name:'Lia do Farol',classId:'healer',factionId:'marine',level:46,
  online:true,equipment:{},actions:{message:null,party:null,crew:null}};
const message=(id,senderId=peer.id)=>({id:String(id),senderId,body:'Mensagem '+id,sentAt:'2026-12-07T15:00:00Z'});
const conversation=(unread,lastMessage=message(1),attention)=>({character:peer,lastMessage,unread,...(attention?{attention}:{})});

(async()=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH});
  const page=await browser.newPage({viewport:{width:393,height:760}});
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  async function mount(conversations=[]){
    await page.goto('about:blank');
    await page.setContent('<div id="app"><button id="chatCornerToggle">Chat</button><div id="dialogBody"></div><section id="floatingChat"><nav class="chat-tabs"><button data-chat-channel="all" aria-pressed="true">Geral</button><button data-chat-channel="system" aria-pressed="false">Sistema</button></nav><div id="gameLog"></div><form id="chatForm"><input id="chatInput" maxlength="500"><button>Enviar</button></form></section></div>');
    await page.addStyleTag({path:path.join(root,'kaizoku-guide.css')});
    await page.addScriptTag({path:path.join(root,'ui-system.js')});
    await page.addScriptTag({path:path.join(root,'social-ui.js')});
    await page.evaluate(({selfId,conversations})=>{
      const chat=document.getElementById('floatingChat'),bar=chat.querySelector('.chat-tabs'),log=chat.querySelector('#gameLog');
      window.fixture={conversations,commands:[],reads:[],messages:conversations.map(c=>c.lastMessage),obscured:false,failContacts:0,now:Date.now()};
      Date.now=()=>fixture.now;
      MareUI.mountPortChat(chat,bar,log,{available:true,portChatAvailable:true,controlled:true,data:{character:{id:selfId}},
        api:async()=>({messages:[],notices:[],available:true})});
      window.social=MareSocialUI.create({chat,body:document.getElementById('dialogBody'),available:()=>true,canWrite:()=>true,
        selfId:()=>selfId,selfName:()=> 'Navegante',faction:()=>null,className:()=> 'Suporte',identity:()=>'',draw:()=>{},alert:()=>{},
        chatObscured:()=>fixture.obscured,openChat:()=>chat.classList.add('hud-open'),openPanel:()=>{},
        read:async query=>{
          fixture.reads.push(query);
          if(query.view==='badge')return {unreadMessages:fixture.conversations.reduce((sum,c)=>sum+c.unread,0)};
          if(query.view==='contacts'){
            if(fixture.failContacts>0){fixture.failContacts--;throw Error('temporary fixture transport failure');}
            return structuredClone({friends:[],incoming:[],outgoing:[],blocked:[],matches:[],conversations:fixture.conversations});
          }
          if(query.view==='messages')return {character:fixture.conversations.find(c=>c.character.id===query.target)?.character,messages:structuredClone(fixture.messages),hasMore:false};
          throw Error('Unexpected fixture read '+query.view);
        },
        command:async(action,payload)=>{
          fixture.commands.push({action,payload});
          if(action==='message.read')for(const c of fixture.conversations)if(c.character.id===payload.targetId){c.unread=0;delete c.attention;}
          return {};
        }});
      bar.addEventListener('click',event=>{
        const channel=event.target.closest('[data-chat-channel]');if(!channel)return;
        for(const button of bar.querySelectorAll('[data-chat-channel]'))button.setAttribute('aria-pressed',String(button===channel));
      });
    },{selfId,conversations});
  }
  const refresh=async()=>{
    await page.evaluate(()=>social.refreshBadge());
    await page.evaluate(()=>new Promise(resolve=>setTimeout(resolve,0)));
  };
  const noticeCount=()=>page.locator('.port-chat-alert-list button').count();
  try{
    // A normal incoming private message must notify before the player opens chat.
    await mount();
    await refresh();
    await page.evaluate(c=>{fixture.conversations=[c];fixture.messages=[c.lastMessage];},conversation(1));
    await refresh();
    assert.equal(await noticeCount(),1,'Ordinary private message is notified while chat is closed');
    assert.match(await page.locator('.port-chat-alert-toggle').textContent(),/notifica/i);
    assert.match(await page.locator('.port-chat-alert-list').textContent(),/Mensagem.*Lia do Farol/);
    assert.equal(await page.locator('#chatCornerToggle').getAttribute('data-private-unread'),'1');
    assert.equal(await page.evaluate(()=>fixture.commands.length),0,'A closed chat cannot mark the message read');

    await refresh();await refresh();
    assert.equal(await noticeCount(),1,'Repeated badge polling never duplicates a private notice');
    await page.evaluate(()=>{floatingChat.classList.add('hud-open');document.querySelector('[data-chat-channel=system]').click();});
    assert.equal(await noticeCount(),1,'Another chat channel keeps the private notification');

    // Clicking the notice while the HUD is obscured must not consume the unread message.
    await page.evaluate(()=>{fixture.obscured=true;document.querySelector('.port-chat-alert-list button').click();});
    await page.locator('[data-private-message="1"]').waitFor();
    assert.equal(await page.evaluate(()=>fixture.commands.length),0,'A modal obscuring the chat cannot mark the message read');
    assert.equal(await noticeCount(),1);
    await page.evaluate(()=>{fixture.obscured=false;social.chatOpened();});
    await page.waitForFunction(()=>fixture.commands.some(c=>c.action==='message.read'));
    await page.waitForFunction(()=>document.querySelector('.port-chat-alerts').hidden);
    assert.equal(await page.evaluate(()=>fixture.commands.find(c=>c.action==='message.read').payload.throughId),'1');

    // HUD minimization hides a still-open private conversation independently of modals.
    await page.evaluate(c=>{
      document.getElementById('app').dataset.hudState='minimized';
      fixture.conversations=[c];fixture.messages.push(c.lastMessage);fixture.now+=2000;
      social.start();
    },conversation(1,message(5)));
    assert.equal(await page.locator('#floatingChat').evaluate(chat=>getComputedStyle(chat).visibility),'hidden');
    await page.waitForFunction(()=>document.querySelector('[data-private-message="5"]'));
    assert.equal(await page.evaluate(()=>fixture.commands.filter(c=>c.action==='message.read').length),1,
      'Polling an active private conversation cannot read a new message while the HUD is minimized');
    assert.equal(await noticeCount(),1,'The minimized HUD retains its unread private notification');
    await page.evaluate(()=>{document.getElementById('app').dataset.hudState='visible';fixture.now+=2000;});
    await page.waitForFunction(()=>fixture.commands.some(c=>c.action==='message.read'&&c.payload.throughId==='5'));
    await page.waitForFunction(()=>document.querySelector('.port-chat-alerts').hidden);

    // Re-entering with the server read state clear cannot restore an old notification.
    await mount([conversation(0)]);await refresh();
    assert.equal(await noticeCount(),0);
    await mount([conversation(0,message(2,selfId))]);await refresh();
    assert.equal(await noticeCount(),0,'Sending a private message does not notify its sender');

    // A latest outgoing message must not replace an older unread incoming message as the jump target.
    await mount([conversation(1,message(2,selfId))]);
    await page.evaluate(m=>{fixture.messages=[m,...fixture.messages];fixture.obscured=true;},message(1));
    await refresh();
    assert.equal(await noticeCount(),1,'Older incoming unread messages remain discoverable');
    await page.evaluate(()=>document.querySelector('.port-chat-alert-list button').click());
    await page.locator('[data-private-message="1"]').waitFor();
    assert.equal(await page.evaluate(()=>fixture.reads.find(q=>q.view==='messages').focus),undefined,'Never jump to the player’s own outgoing message');

    // Existing mentions/replies retain their target; blocked conversations do not notify.
    await mount([conversation(1,message(3),{id:'3',kind:'reply'})]);await refresh();
    assert.match(await page.locator('.port-chat-alert-list').textContent(),/Resposta de Lia/);
    await mount([{...conversation(1),character:{...peer,blockedByYou:true,actions:{...peer.actions,message:'contact_blocked'}}}]);await refresh();
    assert.equal(await noticeCount(),0);

    // A failed inbox lookup is retried even when the unread total has not changed.
    await mount([conversation(1)]);
    await page.evaluate(()=>fixture.failContacts=1);await refresh();
    assert.equal(await noticeCount(),0);await refresh();
    assert.equal(await noticeCount(),1);

    // Reading one thread elsewhere can coincide with another incoming message and keep the same total.
    await mount([conversation(1)]);await refresh();
    await page.evaluate(c=>{fixture.conversations=[c];fixture.now+=16000;},
      {...conversation(1,message(4)),character:{...peer,id:'33333333-3333-4333-8333-333333333333',name:'Nami'}});
    await refresh();
    assert.match(await page.locator('.port-chat-alert-list').textContent(),/Nami/);
    assert.equal(await noticeCount(),1);
    assert.deepEqual(errors,[]);
    console.log('Private notifications: closed chat, other channel, modal, minimized HUD with live polling, read clearing, re-entry, self-send, replies, blocking, retry and same-count replacement passed.');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
