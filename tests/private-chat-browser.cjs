'use strict';
// Real Social renderer and all current HUD styles, with isolated conversation data.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),out=process.env.MARE_QA_DIR||'/tmp/kaizoku-private-chat-qa';
const index=fs.readFileSync(path.join(root,'index.html'),'utf8');
const links=(index.match(/<link\b[^>]*rel="stylesheet"[^>]*>/g)||[]).filter(tag=>fs.existsSync(path.join(root,tag.match(/href="([^"]+)"/)?.[1]||'')));
if(!links.some(tag=>tag.includes('private-chat.css')))links.push('<link rel="stylesheet" href="private-chat.css">');
const html='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+links.join('')+'<style>body{margin:0;background:#131b20}#app{width:100vw;height:100dvh}#dialogBody{display:none}</style><div id="app" class="hud-nautical"><div id="dialogBody"></div><section id="floatingChat" class="floating-chat hud-open" aria-label="Chat"><div class="floating-title"><span></span><button type="button" data-close-window="chat" aria-label="Fechar chat">×</button></div><nav class="chat-tabs" aria-label="Canais de mensagens"><button type="button" data-chat-channel="all" aria-pressed="true">Geral</button><button type="button" data-chat-channel="crew" aria-pressed="false">Tripulação</button><button type="button" data-chat-channel="system" aria-pressed="false">Sistema</button></nav><section class="panel-block journal-block"><div id="gameLog" class="log-scroller">Canal Geral</div><form id="chatForm" class="chat-compose"><input id="chatInput" maxlength="500" placeholder="Mensagem para todos…" aria-label="Mensagem para todos" autocomplete="off"><button type="submit" aria-label="Enviar mensagem">➤</button></form></section></section></div>';

(async()=>{
  fs.mkdirSync(out,{recursive:true});
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:['--no-sandbox','--disable-dev-shm-usage']});
  try{
    const page=await browser.newPage({viewport:{width:1366,height:900}}),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('https://kaizoku.test/**',route=>{
      const url=new URL(route.request().url());
      if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:html});
      const file=path.join(root,decodeURIComponent(url.pathname));
      if(file.startsWith(root+path.sep)&&fs.existsSync(file)&&fs.statSync(file).isFile())return route.fulfill({path:file});
      return route.fulfill({status:204,body:''});
    });
    await page.goto('https://kaizoku.test/');
    await page.addScriptTag({path:path.join(root,'social-ui.js')});
    await page.evaluate(()=>{
      const chat=document.getElementById('floatingChat'),bar=chat.querySelector('.chat-tabs'),input=document.getElementById('chatInput');
      let category='all';
      bar.addEventListener('click',event=>{
        const button=event.target.closest('button');if(!button)return;
        const next=button.dataset.chatChannel||'private';if(next!==category)input.value='';category=next;
        if(button.dataset.chatChannel)for(const tab of bar.querySelectorAll('button'))tab.setAttribute('aria-pressed',String(tab===button));
      });
      const peers={lia:{id:'lia',name:'Lia do Farol',online:true,level:46,classId:'healer',factionId:'marine',equipment:{},actions:{message:null,party:null,crew:'crew_not_joined'}},joao:{id:'joao',name:'João das Ilhas',online:false,level:28,classId:'sword',factionId:'pirate',equipment:{},actions:{message:null,party:null,crew:'crew_not_joined'}}};
      const examples=['Já chegou à Cidade das Conchas?','Estou terminando a caçada. Encontro você no porto.','Vou conferir os equipamentos enquanto isso.','Combinado! Depois seguimos para a próxima ilha.'];
      const messages={lia:Array.from({length:24},(_,i)=>({id:String(i+1),senderId:i%4<2?'lia':'self',body:examples[i%4],sentAt:new Date(Date.UTC(2026,11,10,14,i)).toISOString(),replyTo:null})),joao:[{id:'1',senderId:'joao',body:'Passo no porto mais tarde.',sentAt:'2026-12-10T14:20:00Z'}]};
      window.fixture={peers,messages,commands:[]};
      window.social=MareSocialUI.create({body:document.getElementById('dialogBody'),chat,available:()=>true,canWrite:()=>true,selfId:()=> 'self',selfName:()=> 'Xndr',className:()=> 'Curandeiro',faction:()=> 'Marinha',identity:(_,name)=>name,draw(){},mailReceived(){},alert(message){throw Error(message);},chatObscured:()=>false,openChat(){chat.classList.add('hud-open');},
        read:async query=>query.view==='messages'?{character:peers[query.target],messages:messages[query.target].filter(m=>!query.after||+m.id>+query.after),hasMore:false}:query.view==='contacts'?{friends:Object.values(peers),matches:[],incoming:[],outgoing:[],blocked:[],conversations:Object.values(peers).map(character=>({character,unread:0,lastMessage:messages[character.id].at(-1)}))}:{},
        command:async(action,payload)=>{fixture.commands.push({action,payload});if(action==='message.send')messages[payload.targetId].push({id:String(messages[payload.targetId].length+1),senderId:'self',body:payload.body,sentAt:new Date().toISOString(),replyTo:payload.replyTo?{name:peers[payload.targetId].name,snippet:'Mensagem original'}:null});return {};},
      });
      document.getElementById('chatForm').addEventListener('submit',event=>{event.preventDefault();social.submitChat();});
      social.openContact(peers.lia,'private');
    });
    await page.waitForSelector('[data-private-message="24"]');
    const showBothParticipants=async()=>{
      const visible=await page.locator('.social-chat-log').evaluate(el=>{
        el.scrollTop=el.querySelector('[data-private-message="21"]').offsetTop-6;
        const frame=el.getBoundingClientRect(),rows=[...el.querySelectorAll('article')].filter(row=>{const r=row.getBoundingClientRect();return r.top>=frame.top&&r.bottom<=frame.bottom;});
        return {received:rows.some(row=>!row.classList.contains('social-self')),sent:rows.some(row=>row.classList.contains('social-self'))};
      });
      assert(visible.received&&visible.sent,'conversation screenshot must show complete messages from both participants');
    };
    await showBothParticipants();
    await page.locator('#floatingChat').screenshot({path:path.join(out,'private-chat-conversa.png')});
    await page.locator('#chatInput').fill('Estou a caminho.');
    await page.locator('#chatInput').press('Enter');
    await page.waitForSelector('[data-private-message="25"]');
    assert.equal(await page.locator('#chatInput').inputValue(),'');
    await page.locator('[data-private-message="23"] [data-social-action="private-reply"]').click();
    await page.locator('#chatInput').fill('Trago as poções também.');
    const kept=await page.locator('.social-chat-log').evaluate(el=>{el.scrollTop=260;return el.scrollTop;});
    await page.evaluate(()=>social.openContact(fixture.peers.joao,'private'));
    await page.waitForSelector('.private-chat-person strong:has-text("João")');
    await page.locator('#chatInput').fill('Até mais!');
    await page.locator('[data-private-tab="lia"]').click();
    await page.waitForSelector('.private-chat-person strong:has-text("Lia")');
    assert.equal(await page.locator('#chatInput').inputValue(),'Trago as poções também.');
    assert(await page.locator('.port-chat-draft:not([hidden])').isVisible());
    assert(Math.abs(await page.locator('.social-chat-log').evaluate(el=>el.scrollTop)-kept)<2,'switching must return to the same message position');
    await page.locator('.port-chat-quote-cancel').click();
    await page.locator('#chatInput').fill('');
    for(const [name,width,height] of [['desktop',1366,900],['portrait',390,844],['small',320,640],['landscape',844,390]]){
      await page.setViewportSize({width,height});
      await page.locator('#chatInput').blur();
      await page.locator('.social-chat-log').evaluate(el=>{el.scrollTop=el.scrollHeight;});
      const geometry=await page.evaluate(()=>{
        const rect=selector=>{const r=document.querySelector(selector).getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,right:r.right,bottom:r.bottom};};
        return {chat:rect('#floatingChat'),tabs:rect('#floatingChat>.chat-tabs'),close:rect('[data-close-window="chat"]'),header:rect('.social-thread>header'),log:rect('.social-chat-log'),input:rect('#chatInput'),form:rect('#chatForm'),overflow:document.documentElement.scrollWidth-innerWidth};
      });
      assert(geometry.chat.x>=-1&&geometry.chat.right<=width+1&&geometry.chat.y>=-1&&geometry.chat.bottom<=height+1,name+' chat must fit the viewport: '+JSON.stringify(geometry));
      assert(geometry.tabs.right<=geometry.close.x+1,name+' scrollable channel names must not extend beneath the close button: '+JSON.stringify(geometry));
      assert(geometry.log.h>=76,name+' needs readable history: '+JSON.stringify(geometry));
      assert(geometry.form.y>=geometry.header.bottom&&geometry.form.bottom<=geometry.chat.bottom+1,name+' composer must stay visible');
      assert(geometry.overflow<=1,name+' must have no horizontal page overflow');
      await page.locator('.social-thread-menu summary').click();
      const menu=await page.locator('.social-thread-menu .social-actions').boundingBox();
      assert(menu&&menu.x>=0&&menu.x+menu.width<=width+1,name+' actions menu must fit');
      await page.locator('.social-thread-menu summary').click();
      if(name==='desktop')await showBothParticipants();
      await page.locator('#floatingChat').screenshot({path:path.join(out,'private-chat-'+name+'.png')});
    }
    await page.setViewportSize({width:390,height:844});
    await page.locator('#floatingChat').evaluate(el=>{const scale=Number(getComputedStyle(el).zoom)||1;el.classList.add('mobile-chat-keyboard');el.style.setProperty('--mobile-keyboard-height',Math.floor(340/scale)+'px');el.style.setProperty('--mobile-keyboard-bottom',Math.round(504/scale)+'px');});
    const fit=await page.locator('#chatForm').boundingBox();
    const keyboard=await page.locator('#floatingChat').evaluate(el=>{const s=getComputedStyle(el),r=el.getBoundingClientRect();return {bottom:s.bottom,zoom:s.zoom,height:s.height,top:r.top,bottomEdge:r.bottom};});
    await page.locator('#floatingChat').screenshot({path:path.join(out,'private-chat-keyboard.png')});
    assert(fit&&fit.y>=0&&fit.y+fit.height<=340,'composer must fit above the software keyboard: '+JSON.stringify({fit,keyboard}));
    assert.deepEqual(errors,[]);
    console.log('Private chat: Enter/reply/drafts/reading position, desktop, 390px, 320px, landscape and software keyboard passed. Screenshots: '+out);
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
