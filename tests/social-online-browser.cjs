'use strict';
// Real client and HUD in Chromium. HTTP fixtures here complement the separate server integration suite.
const assert=require('node:assert/strict');
const path=require('node:path');
const os=require('node:os');
const fs=require('node:fs');
const {chromium}=require('playwright');
const A=require('../character-appearance.js');
const classes=require('../character-system.js');
const catalog=require('../character-catalog.js').create({characters:classes});
const forge=require('../forge-system.js');
const itemCatalog=require('../item-catalog.js').create({forge,prison:require('../prison-system.js'),haki:require('../haki-system.js'),akuma:require('../akuma-system.js'),hakiProgression:require('../haki-progression.js')});
const player={id:'11111111-1111-4111-8111-111111111111',name:'Navegante',classId:'sword',factionId:'pirate'};
const peer={id:'22222222-2222-4222-8222-222222222222',name:'Lia do Farol',classId:'healer',factionId:'marine',level:46,online:true,
  appearance96:A.defaults,equipment:{},publicProfile:{title:'Tenente',power:18490,equipmentHidden:true},crew:{tag:'FAR',flag:'1'.repeat(1024)},actions:{message:null,party:'party_full',crew:'crew_not_joined'}};
const letterId='33333333-3333-4333-8333-333333333333';
const tradeId='44444444-4444-4444-8444-444444444444';
const requestId='55555555-5555-4555-8555-555555555555';
const now=new Date().toISOString();
const item=(name,id,level)=>({id,def:Number(Object.entries(itemCatalog.items).find(([,x])=>x?.name?.includes(name))[0]),level,plus:2,rarity:'rare',potential:72,locked:false,origin:'Teste isolado'});
const weapon=item('Sabre','dev-sabre',28),armor=item('Casaco','dev-casaco',25),extra=item('Botas','dev-botas',26);
const inspectedSlot=itemCatalog.items[armor.def].slot;
const generated=forge.generateItem({...armor,plus:8},itemCatalog.items,()=>.5,{potential:72});
const inspected={def:generated.def,level:generated.level,plus:generated.plus,rarity:generated.rarity,potential:generated.potential,
  generation:generated.generation,baseAttributes:generated.baseAttributes,baseStats:generated.baseStats,extras:generated.extras,
  sockets:[forge.pearls[0].id,null],durability:50000,bound:true,origin:'Masmorra de Chefes',power:527};
const stock=Array.from({length:49},(_,index)=>({...([extra,weapon,armor][index%3]),id:'stock-'+index}));
const equipment=Object.fromEntries([...itemCatalog.inventorySlotsLeft,...itemCatalog.inventorySlotsRight].map(key=>[key,null]));
const allocated={strength:0,dexterity:0,vitality:0,intelligence:0,spirit:0};
const stats=classes.derive({classId:'sword',level:45,attributes:allocated},catalog.classes.sword,catalog.factions.pirate,forge.aggregate(equipment,itemCatalog.items));
const journalOnly=process.env.MARE_BROWSER_JOURNAL_ONLY==='1';
const wire={combatPreview:{rulesetId:'original-character-v1',stats,maxHp:stats.maxHP},socialAvailable:true,state:{characterId:player.id,version:1,level:45,experience:'5000',gold:'40000'},inventory:{items:[],equipped:{weapon:null,armor:null}},itemCatalog:[],
  profile:{rulesetId:'original-profile-v1',appearance:A.defaults,preferences:{},identity:{name:player.name,classId:player.classId,factionId:player.factionId},createdAt:now},
  originalInventory:{catalogId:'original-game-v1',inventory:[weapon],equipment,potions:4,materials:3,forgeVersion:4,forgeSeq:0,forgeHistory:[]},
  attributes:{allocated:{strength:0,dexterity:0,vitality:0,intelligence:0,spirit:0},available:0},progression:{xpIntoLevel:'0',xpForNextLevel:'500'},
  journey:{started:false},hunt:{status:'locked'},combat:{status:'locked'}};

(async()=>{
  const url=process.env.MARE_TEST_URL||'http://127.0.0.1:8191/';
  const out=process.env.MARE_QA_DIR||path.join(os.tmpdir(),'mare-social-browser');
  fs.mkdirSync(out,{recursive:true});
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH});
  const page=await browser.newPage({viewport:{width:1440,height:900}});
  const errors=[],commands=[],faults=[];
  let profileHidden=false;
  let unread=1, claimed=false, accepted=false, locked=false, peerLocked=false, confirmed=false, offered=false, completed=false, cancelled=false, offerVersion=2;
  const contact=(index,name)=>({...peer,id:'66666666-6666-4666-8666-'+String(index).padStart(12,'0'),name,crew:null,actions:{message:null,party:null,crew:null}});
  const joao=contact(1,'João da Maré'),rui=contact(2,'Rui do Porto'),ana=contact(3,'Ana das Velas'),ivo=contact(4,'Ivo das Ilhas');
  const friendRequest=(index,character)=>({id:'77777777-7777-4777-8777-'+String(index).padStart(12,'0'),character,createdAt:now});
  const contacts={friends:[peer],incoming:[],outgoing:[],blocked:[]};
  const news={id:'notas-do-cais',type:'update',title:'Notas do cais no Jornal',summary:'As atualizações do servidor agora saem no Jornal do Morgan.\nConsulte as edições anteriores na aba Atualizações.',version:'2.0',publishedAt:'2026-11-28T01:12:00Z',readAt:now,isNew:false};
  let mailLetters=[{id:letterId,source:'dungeon',title:'Baú de Morgan',message:'Recompensa por vencer Morgan.',createdAt:now,readAt:null,claimedAt:null,attachments:[armor]}];
  let messages=[{id:'1',senderId:peer.id,body:'<b>Olá!</b> Tudo pronto para zarpar?',sentAt:now}];
  const last=()=>messages.at(-1);
  const availableTrade=()=>({id:tradeId,status:accepted?'active':'pending',initiatorId:peer.id,partnerId:peer.id,partnerName:peer.name,expiresAt:new Date(Date.now()+80000).toISOString(),offerVersion,ownLocked:locked,peerLocked,ownConfirmed:confirmed,peerConfirmed:false,ownItems:offered?[{item:weapon,quantity:1}]:[],peerItems:accepted?[{item:armor,quantity:1}]:[]});
  const screenshot=async filename=>{
    await page.waitForFunction(()=>{
      const body=document.querySelector('#panelOverlay:not(.hidden) #dialogBody');if(!body)return true;
      const bounds=body.getBoundingClientRect();
      return [...body.querySelectorAll('img')].filter(img=>{
        const r=img.getBoundingClientRect();
        return r.width>0&&r.height>0&&r.bottom>Math.max(0,bounds.top)&&r.top<Math.min(innerHeight,bounds.bottom)&&r.right>Math.max(0,bounds.left)&&r.left<Math.min(innerWidth,bounds.right);
      }).every(img=>img.complete&&img.naturalWidth>0);
    });
    await page.screenshot({path:path.join(out,filename)});
  };
  try{
    page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack);});
    page.on('response',r=>{if(r.status()>=400&&/social-ui/.test(r.url()))faults.push(r.url());});
    await page.route('https://**/*',r=>r.abort());
    await page.route('**/journal-feed.json',r=>r.fulfill({json:[
      {id:news.id,type:'update',title:'Edição anterior da mesma nota',summary:'Versão estática.'},
      {id:'aviso-cais',type:'notice',title:'Aviso do cais',summary:'Um aviso do feed estático.'},
    ]}));
    await page.route(url,async r=>{
      const response=await r.fetch(),html=await response.text();
      const scripts='<script defer src="/apps/account-client/game-session.js"></script><script defer src="/apps/account-client/game-ui.js"></script>';
      // Match the gateway: account styles load before the game styles and bound the BETA dock.
      const styled=html.includes('/apps/account-client/game.css')||html.includes('/online/game.css')?html:html.replace('<head>','<head><link rel="stylesheet" href="/apps/account-client/game.css">');
      await r.fulfill({response,body:styled.includes('account-client/game-session.js')?styled:styled.replace(/<script defer src="game\.js/,scripts+'<script defer src="game.js')});
    });
    await page.route('**/v1/**',async r=>{
      const request=new URL(r.request().url()),p=request.pathname,q=request.searchParams;
      const reply=body=>r.fulfill({json:body});
      if(p==='/v1/me')return reply({character:player});
      if(p.endsWith('/auth/csrf'))return reply({csrfToken:'fixture'});
      if(p.endsWith('/online-state'))return reply(wire);
      if(p.endsWith('/control')||p.endsWith('/renew'))return reply({epoch:1,token:'x'.repeat(43)});
      if(p==='/v1/characters/'+player.id+'/kingdom-war'&&r.request().method()==='GET')return r.fulfill({status:404,json:{error:'not_found'}});
      if(p.endsWith('/social')){
        const view=q.get('view');
        if(view==='badge')return reply({friendRequests:0,unreadMessages:unread,pending:claimed?0:1,tradeInvites:accepted?0:1});
        if(view==='journal')return reply(q.has('before')?{
          updates:[{...news,id:'nota-anterior',title:'Nota anterior',summary:'Exemplo de texto literal: <b>Conteúdo oficial</b>.',version:'1.9',publishedAt:'2026-11-21T01:12:00Z',readAt:null}],nextCursor:null,
        }:{updates:[news],nextCursor:news.id});
        if(view==='contacts')return reply({...contacts,matches:q.get('q')?[{...joao,friendState:contacts.friends.some(p=>p.id===joao.id)?'accepted':contacts.outgoing.some(r=>r.character.id===joao.id)?'outgoing':'none'}]:[],onlineCount:contacts.friends.filter(p=>p.online).length,conversations:[{character:peer,lastMessage:last(),unread}]});
        if(view==='profile'){
          assert.equal(q.get('target'),peer.id);
          const items=profileHidden?{}:{[inspectedSlot]:inspected};
          const equipment=profileHidden?{}:{[inspectedSlot]:{def:inspected.def}};
          return reply({character:{...peer,equipment,publicProfile:{...peer.publicProfile,bounty:'5450750',equipmentHidden:profileHidden,items}}});

        }
        if(view==='messages')return reply({character:peer,messages:messages.filter(m=>!q.has('after')||+m.id>+q.get('after')),hasMore:false});
        if(view==='mail'){
          if(q.has('before'))await new Promise(resolve=>setTimeout(resolve,250));
          const filtered=mailLetters.filter(l=>!l.archived&&(q.get('tab')==='claimed')===!!l.claimedAt),offset=q.has('before')?6:0;
          return reply({pending:mailLetters.filter(l=>!l.claimedAt).length,unread:mailLetters.filter(l=>!l.readAt&&!l.claimedAt).length,nextCursor:filtered.length>6&&!offset?'older':null,letters:filtered.slice(offset,offset+6)});
        }
        if(view==='trade')return reply({trade:completed||cancelled?null:availableTrade(),eligibleItems:offered?[extra,...stock]:[weapon,extra,...stock],invites:[],history:completed?[{id:tradeId,partnerName:peer.name,completedAt:now,sent:[{item:weapon,quantity:1}],received:[{item:armor,quantity:1}]}]:[]});
      }
      if(p.endsWith('/commands')){
        const c=r.request().postDataJSON();commands.push(c);
        if(c.action==='friend.request')contacts.outgoing.push(friendRequest(4,joao));
        if(c.action==='friend.cancel')contacts.outgoing=contacts.outgoing.filter(r=>r.id!==c.payload.requestId);
        if(c.action==='friend.respond'){
          const row=contacts.incoming.find(r=>r.id===c.payload.requestId);
          if(c.payload.accept)contacts.friends.push(row.character);
          contacts.incoming=contacts.incoming.filter(r=>r.id!==c.payload.requestId);
        }
        if(c.action==='friend.remove')contacts.friends=contacts.friends.filter(p=>p.id!==c.payload.targetId);
        if(c.action==='contact.block'){
          if(c.payload.blocked){
            const person=contacts.friends.find(p=>p.id===c.payload.targetId);
            contacts.blocked.push({...person,blockedByYou:true});contacts.friends=contacts.friends.filter(p=>p.id!==c.payload.targetId);
          }else contacts.blocked=contacts.blocked.filter(p=>p.id!==c.payload.targetId);
        }
        if(c.action==='message.read')unread=0;
        if(c.action==='message.send')messages.push({id:'2',senderId:player.id,body:c.payload.body,sentAt:now});
        if(c.action==='mail.read')mailLetters.find(l=>l.id===c.payload.mailId).readAt=now;
        if(c.action==='mail.archive')mailLetters.find(l=>l.id===c.payload.mailId).archived=true;
        if(c.action==='mail.archive-claimed')mailLetters.filter(l=>l.claimedAt).forEach(l=>l.archived=true);
        if(c.action==='mail.claim'||c.action==='mail.claim-all'){
          const rows=mailLetters.filter(l=>!l.claimedAt&&(c.action==='mail.claim-all'||l.id===c.payload.mailId));
          rows.forEach(l=>l.claimedAt=now);claimed=true;return reply({mail:{claimed:rows.map(l=>l.id),pending:[]}});
        }
        if(c.action==='trade.respond')accepted=true;
        if(c.action==='trade.offer'){offered=true;offerVersion++;}
        if(c.action==='trade.lock')locked=c.payload.locked;
        if(c.action==='trade.confirm')confirmed=true;
        if(c.action==='trade.cancel')cancelled=true;
        return reply({});
      }
      return reply({});
    });
    await page.goto(url);
    await page.waitForFunction(()=>window.MareGameSession?.controlled&&document.querySelector('#socialMenuTrigger'),{},{timeout:12000}).catch(async e=>{console.error(await page.evaluate(()=>({text:document.body.innerText.slice(0,300),control:window.MareGameSession?.controlled,available:window.MareGameSession?.available,data:window.MareGameSession?.data?.character,title:document.title})));throw e;});
    await page.locator('#gameLoading').waitFor({state:'hidden'});
    const chatClose=page.locator('#floatingChat.hud-open [data-close-window]');
    if(await chatClose.isVisible())await chatClose.click();
    const open=async(id)=>{
      const close=page.locator('.social-mode #closePanel');
      if(await close.isVisible())await close.click();
      await page.locator('#socialMenuTrigger').click();
      await page.locator('#socialQuickMenu [data-social-open="'+id+'"]').click();
      assert.equal(await page.locator('#dialogBody [data-social-open]').count(),0,'Independent Social panel; shortcuts belong only to the main Social menu');
    };
    await page.locator('#captainMenuTrigger').click();
    await page.locator('[data-captain-section=journal]').click();
    await page.locator('[data-journal-view=updates]').click();
    await page.locator('[data-journal-tab=update]').click();
    const publication=page.locator('.captain-news-item').filter({hasText:news.title});
    await publication.getByText('Versão 2.0',{exact:true}).waitFor();
    await publication.getByText('Lida',{exact:true}).waitFor();
    assert.equal(await publication.locator('time').textContent(),'27/11/2026');
    assert.equal(await publication.locator('p br').count(),1);
    assert.equal(await page.getByText('Edição anterior da mesma nota',{exact:true}).count(),0);
    await page.getByRole('button',{name:'Carregar mais atualizações',exact:true}).click();
    const previous=page.locator('.captain-news-item').filter({hasText:'Nota anterior'});
    await previous.getByRole('heading',{name:'Nota anterior',exact:true}).waitFor();
    assert.match(await previous.locator('p').textContent(),/<b>Conteúdo oficial<\/b>/);
    assert.equal(await previous.locator('p b').count(),0);
    assert.equal(await page.locator('.captain-news-item').count(),2);
    await screenshot('00-jornal-atualizacoes.png');
    await page.locator('#closePanel').click();

    if(journalOnly){
      await open('mail');
      await page.locator('.mail-reading').getByRole('heading',{name:'Baú de Morgan',exact:true}).waitFor();
      assert.equal(await page.getByText(news.title,{exact:true}).count(),0);
      await screenshot('01-correio-recompensa.png');
      await page.getByRole('button',{name:'Resgatar',exact:true}).click();
      await page.getByText('Nenhuma recompensa pendente.',{exact:true}).waitFor();
      assert.equal(commands.find(c=>c.action==='mail.claim').payload.mailId,letterId);
      assert.deepEqual(errors,[]);
      console.log('Jornal: publicação paginada e sem duplicata. Correio: recompensa legítima resgatada.');
      return;
    }
    await page.locator('#socialMenuTrigger').click();
    await page.locator('#chatCornerToggle[data-private-unread="1"]').waitFor({state:'attached'});
    assert.deepEqual(await page.locator('#socialQuickMenu [role=menuitem]').evaluateAll(buttons=>
      buttons.map(button=>button.dataset.socialOpen||Object.keys(button.dataset).find(key=>key.endsWith('Open')))
    ),['partyOpen','crewOpen','friends','mail','trade','marketOpen','kairosekiOpen']);
    await screenshot('01-social.png');
    await page.locator('#socialQuickMenu [data-social-open="friends"]').click();
    await page.getByText('1 de 1 online',{exact:false}).waitFor();
    await page.waitForFunction(()=>{
      const canvas=document.querySelector('canvas[data-social-portrait][data-ready=true]');
      return canvas&&Array.from(canvas.getContext('2d').getImageData(0,0,48,26).data).filter((n,i)=>i%4===3&&n>64).length>90;
    });
    assert.equal(await page.getByRole('button',{name:'Convidar para Party'}).isDisabled(),true);
    const friendsGlass=await page.locator('.social-mode .dialog').evaluate(el=>{
      const s=getComputedStyle(el),r=el.getBoundingClientRect();
      return {width:r.width,height:r.height,border:s.borderTopWidth,image:s.borderImageSource,radius:s.borderTopLeftRadius,blur:s.backdropFilter};
    });
    assert(friendsGlass.width>=500&&friendsGlass.width<=901&&friendsGlass.height<=721,'Friends fits the approved search-and-list V4 frame: '+JSON.stringify(friendsGlass));
    assert.equal(friendsGlass.border,'1px');assert.equal(friendsGlass.image,'none');assert(parseFloat(friendsGlass.radius)>=6&&parseFloat(friendsGlass.radius)<=20);assert.match(friendsGlass.blur,/blur/);
    await screenshot('02-amigos.png');
    assert.equal(await page.locator('[data-social-action=profile] svg').count(),1,'Friends controls use labeled vectors');
    await page.getByRole('button',{name:'Ver perfil',exact:true}).click();
    await page.getByRole('heading',{name:'Perfil do personagem'}).waitFor();
    const publicProfile=page.locator('[data-social-profile="'+peer.id+'"]');
    await publicProfile.getByRole('heading',{name:/Lia do Farol \[FAR\]/}).waitFor();
    await publicProfile.getByText('5.450.750 Berry',{exact:true}).waitFor();
    assert.equal(await publicProfile.locator('.social-profile-faction .faction-label[data-faction=marine]').innerText(),require('../character-catalog.js').factionNames.marine);
    assert.match(await publicProfile.locator('.social-profile-faction').innerText(),/MARINHA\s*—\s*Tenente/);
    assert.equal(await publicProfile.locator('.social-profile-title').innerText(),'Tenente');
    assert.match(await publicProfile.locator('.social-profile-class').innerText(),/Curandeiro|Suporte/);
    assert.match(await publicProfile.locator('.social-profile-power').innerText(),/18\.490/);
    const publicItem=publicProfile.locator('[data-social-profile-item]');
    await publicItem.hover();
    const itemTip=page.locator('#gameTooltip:not(.hidden)');
    await itemTip.getByRole('heading',{name:/LV\. 25 .*\+8/}).waitFor();
    assert.match(await itemTip.locator('.game-tip-stats').innerText(),/Defesa/);
    assert.match(await itemTip.locator('.equipment-potential').innerText(),/72%/);
    assert.match(await itemTip.locator('.equipment-pearls').innerText(),/1\/2/);
    assert.match(await itemTip.locator('.equipment-durability').innerText(),/50%/);
    assert.match(await itemTip.locator('.game-tip-power').innerText(),/527/);
    assert.equal(await itemTip.locator('.game-tip-compare').count(),0);
    await page.keyboard.press('Escape');
    await itemTip.waitFor({state:'hidden'});
    assert(await publicProfile.isVisible());
    await publicItem.focus();
    await itemTip.waitFor();
    await page.getByRole('button',{name:'Voltar',exact:true}).click();
    profileHidden=true;
    await page.getByRole('button',{name:'Ver perfil',exact:true}).click();
    await publicProfile.getByText('5.450.750 Berry',{exact:true}).waitFor();
    assert(await publicProfile.getByText('Equipamentos ocultos.').isVisible());
    assert.equal(await publicItem.count(),0);
    await page.getByRole('button',{name:'Voltar',exact:true}).click();
    assert.equal(await page.locator('#socialFriendsFilter').count(),0,'No local filter for a single friend');
    assert.equal(await page.locator('[data-friends-section=requests]').count(),0,'No empty requests section');
    for(const [width,height] of [[1920,1080],[1366,768],[1024,768],[768,1024],[390,844],[360,800],[844,390]]){
      await page.setViewportSize({width,height});
      const box=await page.locator('.friends-desk').evaluate(el=>{
        const dialog=el.closest('.dialog').getBoundingClientRect(),list=el.querySelector('.friends-list');
        return {left:dialog.left,right:dialog.right,bottom:dialog.bottom,width:dialog.width,overflow:el.scrollWidth>el.clientWidth+1,listHeight:list.clientHeight};
      });
      assert(box.width<=561&&box.left>=0&&box.right<=width&&box.bottom<=height&&!box.overflow&&box.listHeight>80,'Compact Friends fits '+width+': '+JSON.stringify(box));
      if(width===390||width===844)await screenshot('02a-amigos-'+width+'.png');
    }
    await page.setViewportSize({width:1440,height:900});
    contacts.incoming=[friendRequest(1,rui),friendRequest(2,ana)];contacts.outgoing=[friendRequest(3,ivo)];
    await page.locator('#socialFriendSearch').fill('João');
    await page.locator('#socialFriendSearch').press('Enter');
    await page.locator('[data-social-action=friend-accept]').nth(1).waitFor();
    await screenshot('02b-amigos-solicitacoes.png');
    await page.getByRole('button',{name:'Adicionar amigo',exact:true}).click();
    await page.getByText('Solicitação enviada',{exact:true}).waitFor();
    assert.equal(commands.find(c=>c.action==='friend.request').payload.targetId,joao.id);
    await page.locator('[data-social-action=friend-accept][data-social-id="'+friendRequest(1,rui).id+'"]').click();
    await page.locator('[data-friends-section=contacts] [data-social-id="'+rui.id+'"]').first().waitFor();
    await page.locator('[data-social-action=friend-decline][data-social-id="'+friendRequest(2,ana).id+'"]').click();
    await page.locator('[data-social-action=friend-decline]').waitFor({state:'detached'});
    await page.locator('[data-social-action=friend-cancel][data-social-id="'+friendRequest(3,ivo).id+'"]').click();
    await page.locator('[data-social-action=friend-cancel][data-social-id="'+friendRequest(3,ivo).id+'"]').waitFor({state:'detached'});
    assert(commands.some(c=>c.action==='friend.respond'&&c.payload.accept)&&commands.some(c=>c.action==='friend.respond'&&!c.payload.accept));
    await page.locator('[data-social-action=party][data-social-id="'+rui.id+'"]').click();
    await page.getByText('Convite de grupo enviado.',{exact:true}).waitFor();
    await page.locator('[data-social-action=crew][data-social-id="'+rui.id+'"]').click();
    await page.getByText('Convite de tripulação enviado.',{exact:true}).waitFor();
    assert.equal(commands.find(c=>c.action==='party.invite').payload.targetId,rui.id);
    assert.equal(commands.find(c=>c.action==='crew.invite').payload.targetId,rui.id);
    await page.locator('[data-friends-section=contacts] [data-social-action=block][data-social-id="'+rui.id+'"]').click();
    const unblock=page.locator('[data-friends-section=blocked] [data-social-action=block][data-social-id="'+rui.id+'"]');
    await unblock.waitFor();await unblock.click();await unblock.waitFor({state:'detached'});
    assert(commands.some(c=>c.action==='contact.block'&&c.payload.blocked)&&commands.some(c=>c.action==='contact.block'&&!c.payload.blocked));
    await page.locator('[data-social-action=remove][data-social-id="'+peer.id+'"]').click();
    await page.getByText('Você ainda não adicionou amigos.',{exact:true}).waitFor();
    assert.equal(commands.find(c=>c.action==='friend.remove').payload.targetId,peer.id);
    contacts.friends=[peer];contacts.outgoing=[];

    await page.locator('#closePanel').click();
    assert.equal(await page.locator('#socialQuickMenu [data-social-open=messages]').count(),0);
    await page.locator('#chatCornerToggle').click();
    await page.locator('#floatingChat [data-private-tab]').click();
    await page.locator('.social-chat-log article').waitFor();
    assert.equal(await page.locator('.social-chat-log p b').count(),0);
    assert.match(await page.locator('.social-chat-log p').textContent(),/<b>Olá!<\/b>/);
    await page.waitForFunction(()=>!window.MareGameSession.busy);
    await page.locator('#chatInput').fill('Vamos, tripulação!');
    await page.locator('#chatInput').press('Enter');
    await page.getByText('Vamos, tripulação!',{exact:true}).waitFor();
    assert(!commands.some(c=>c.action==='battle.skill'));
    assert(await page.locator('.social-chat-log').evaluate(el=>el.clientHeight>=76),'Private chat needs room for more than one line');
    await screenshot('03-mensagem-privada.png');
    await page.locator('[data-chat-channel="system"]').click();
    assert.equal(await page.locator('.social-thread').isVisible(),false);
    await page.locator('#floatingChat [data-close-window]').click();
    await open('mail');await page.locator('.mail-reading').getByRole('heading',{name:'Baú de Morgan',exact:true}).waitFor();
    assert.equal(await page.getByText(news.title,{exact:true}).count(),0);
    const mailGlass=await page.locator('.social-mode .dialog').evaluate(el=>{
      const s=getComputedStyle(el),r=el.getBoundingClientRect();
      return {width:r.width,height:r.height,border:s.borderTopWidth,image:s.borderImageSource,radius:s.borderTopLeftRadius,blur:s.backdropFilter};
    });
    assert(mailGlass.width>=900&&mailGlass.width<=1400&&mailGlass.height>=450&&mailGlass.height<=860,'Mail keeps a readable independent window: '+JSON.stringify(mailGlass));
    const mailColumns=await page.locator('.mail-workspace').evaluate(el=>{const list=el.querySelector('.mail-list').getBoundingClientRect(),reading=el.querySelector('.mail-reading').getBoundingClientRect();return {separate:list.right<=reading.left,aligned:Math.abs(list.top-reading.top)<2};});
    assert(mailColumns.separate&&mailColumns.aligned,'V4 mail list and selected delivery are side by side');
    assert.equal(mailGlass.border,'1px');assert.equal(mailGlass.image,'none');assert(parseFloat(mailGlass.radius)>=6&&parseFloat(mailGlass.radius)<=20);assert.match(mailGlass.blur,/blur/);
    await screenshot('04-correio.png');
    await page.getByRole('button',{name:'Marcar como lida',exact:true}).click();
    await page.locator('.social-letter[data-mail-state=read]').waitFor();
    assert.equal(commands.find(c=>c.action==='mail.read').payload.mailId,letterId);
    assert.equal(await page.locator('.mail-reading .rarity-rare').count(),1,'Selected mail attachment keeps rarity');
    await page.getByRole('button',{name:'Resgatar',exact:true}).click();
    await page.getByText('Nenhuma recompensa pendente.',{exact:true}).waitFor();
    await page.getByRole('button',{name:'Resgatadas',exact:true}).click();
    await page.locator('.mail-reading').getByRole('heading',{name:'Baú de Morgan',exact:true}).waitFor();
    await page.getByRole('button',{name:'Arquivar',exact:true}).click();
    await page.getByText('Nenhuma recompensa resgatada.',{exact:true}).waitFor();
    assert.equal(commands.find(c=>c.action==='mail.archive').payload.mailId,letterId);
    mailLetters=Array.from({length:9},(_,i)=>({id:'33333333-3333-4333-8333-'+String(i+10).padStart(12,'0'),source:['dungeon','event','system','market'][i%4],title:['Baú de Morgan','Recompensa da temporada','Entrega do porto','Venda concluída'][i%4]+' · '+(i+1),message:'Sua recompensa está pronta para resgate. Obrigado por navegar conosco.',createdAt:now,readAt:i%2?now:null,claimedAt:null,attachments:[armor,weapon]}));
    await page.locator('[data-social-action=mail-tab][data-social-id=pending]').click();
    await page.locator('.social-letter').nth(5).waitFor();
    const beforeSelection=commands.length;
    await page.locator('[data-social-action=mail-select]').nth(1).click();
    await page.locator('.mail-reading').getByRole('heading',{name:mailLetters[1].title,exact:true}).waitFor();
    assert.equal(commands.length,beforeSelection,'Selecting a delivery does not mark it read or claim it');
    await page.locator('.mail-reading [data-social-item]').first().hover();
    await page.locator('#gameTooltip:not(.hidden)').waitFor();
    await page.locator('[data-social-action=mail-select]').first().click();
    await screenshot('04a-correio-entregas.png');
    for(const [width,height] of [[1920,1080],[1366,768],[1024,768],[768,1024],[390,844],[360,800],[844,390]]){
      await page.setViewportSize({width,height});
      const layout=await page.locator('.mail-desk').evaluate(el=>{
        const list=el.querySelector('.mail-list'),toolbar=el.querySelector('.mail-toolbar'),dialog=el.closest('.dialog'),r=dialog.getBoundingClientRect();
        return {overflow:el.scrollWidth>el.clientWidth+1,listHeight:list.clientHeight,toolbarBottom:toolbar.getBoundingClientRect().bottom,bottom:r.bottom,left:r.left,right:r.right};
      });
      assert(!layout.overflow&&layout.listHeight>80&&layout.toolbarBottom<height&&layout.bottom<=height&&layout.left>=0&&layout.right<=width,'Mail fits '+width+': '+JSON.stringify(layout));
      assert(await page.locator('.social-tile').first().evaluate(el=>Math.abs(el.offsetWidth-el.offsetHeight)<1),'Square attachment slots');
      if(width===390||width===844)await screenshot('04b-correio-'+width+'.png');
    }
    await page.setViewportSize({width:1440,height:900});
    await page.getByRole('button',{name:'Carregar mais',exact:true}).click();
    await page.locator('.social-letter').nth(8).waitFor();
    assert.equal(await page.locator('.social-letter').count(),9,'Pagination preserves previous deliveries');
    await page.locator('.mail-list').evaluate(el=>el.scrollTop=100);
    await page.locator('[data-social-action=mail-read]').first().click();
    await page.waitForFunction(()=>document.querySelector('.social-letter')?.dataset.mailState==='read');
    assert(await page.locator('.mail-list').evaluate(el=>el.scrollTop>=95),'Reading preserves the delivery list position');
    await page.locator('[data-social-action=mail-claim-all]').click();
    await page.getByText('Nenhuma recompensa pendente.',{exact:true}).waitFor();
    assert.equal(await page.locator('[data-social-action=mail-claim-all]').isDisabled(),true);
    await page.locator('[data-social-action=mail-tab][data-social-id=claimed]').click();
    await page.locator('.social-letter[data-mail-state=claimed]').nth(5).waitFor();
    await screenshot('04c-correio-resgatadas.png');
    await page.locator('[data-social-action=mail-archive-claimed]').click();
    await page.getByText('Nenhuma recompensa resgatada.',{exact:true}).waitFor();
    assert(commands.some(c=>c.action==='mail.claim-all')&&commands.some(c=>c.action==='mail.archive-claimed'));
    await open('trade');
    await page.locator('.trade-invite[data-trade-tone="proposed"]').waitFor();
    await page.getByRole('button',{name:'Aceitar',exact:true}).click();
    await page.getByText('Seu inventário negociável',{exact:true}).waitFor();
    await page.locator('.trade-steps [aria-current="step"]').getByText('Propor itens').waitFor();
    await page.locator('.social-offer[data-trade-tone="proposed"]').first().waitFor();
    const glass=await page.locator('.social-mode .dialog').evaluate(el=>{
      const s=getComputedStyle(el),r=el.getBoundingClientRect();
      return {width:r.width,height:r.height,border:s.borderTopWidth,image:s.borderImageSource,radius:s.borderTopLeftRadius,blur:s.backdropFilter,font:getComputedStyle(document.querySelector('.trade-desk')).fontFamily};
    });
    assert(glass.width>=900&&glass.width<=1400&&glass.height>=450&&glass.height<=860,'Trade fits both offers and persistent actions: '+JSON.stringify(glass));
    assert.equal(glass.border,'1px');assert.equal(glass.image,'none');assert(parseFloat(glass.radius)>=6&&parseFloat(glass.radius)<=20);assert.match(glass.blur,/blur/);assert.match(glass.font,/Inter|system-ui/);
    assert.equal(await page.locator('.trade-steps svg').count(),3,'Steps use crisp vector icons');
    await screenshot('05a-troca-proposta.png');
    for(const [width,height] of [[1920,1080],[1366,768],[1024,768],[768,1024],[390,844],[360,800],[844,390]]){
      await page.setViewportSize({width,height});
      assert(await page.locator('.trade-actions').evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight),'Ações visíveis durante a edição');
      assert(await page.locator('.social-content').evaluate(el=>el.scrollWidth<=el.clientWidth+2),'Troca cabe sem rolagem horizontal');
      assert(await page.locator('.trade-guidance').evaluate(el=>{
        const text=document.createRange();text.selectNodeContents(el);
        return text.getBoundingClientRect().bottom<=el.nextElementSibling.getBoundingClientRect().top;
      }),'Orientação da troca permanece acima das ofertas em '+width+' px');
      assert(await page.locator('.social-bag-grid').evaluate(el=>el.scrollHeight>el.clientHeight),'Mochila extensa rola dentro da grade');
      assert(await page.locator('.social-tile').first().evaluate(el=>Math.abs(el.offsetWidth-el.offsetHeight)<=1),'Item slots stay square');
      if(height===390){
        await page.locator('.trade-workspace').evaluate(el=>el.scrollTop=50);
        peer.name='Lia do Farol — navegadora';
        await page.locator('.trade-offer-head').getByText(peer.name,{exact:true}).waitFor();
        assert(await page.locator('.trade-workspace').evaluate(el=>el.scrollTop>=45),'Live refresh preserves the negotiation scroll position');
        peer.name='Lia do Farol';
      }
      await screenshot('05b-troca-'+width+'.png');
    }
    await page.setViewportSize({width:1440,height:900});
    const confirm=page.getByRole('button',{name:'Confirmar troca',exact:true});
    assert.equal(await confirm.isDisabled(),true);
    await page.locator('[data-social-action="offer-add"][data-social-id="dev-sabre"]').click();
    await page.getByRole('button',{name:'Aplicar',exact:true}).click();
    await page.locator('[data-social-action="offer-edit"]').waitFor();
    await page.getByRole('button',{name:'Travar minha oferta',exact:true}).click();
    await page.getByText('Aguardando o outro jogador travar a oferta.').waitFor();
    assert.equal(await page.locator('.social-offer[data-trade-tone="accepted"]').count(),1);
    assert.equal(await confirm.isDisabled(),true);
    peerLocked=true;
    await page.getByText('Você entrega',{exact:true}).waitFor();
    await page.locator('.trade-steps [aria-current="step"]').getByText('Confirmar troca').waitFor();
    assert.equal(await page.locator('.social-bag-grid').count(),0);
    await screenshot('05-troca.png');
    await confirm.click();
    await page.locator('.social-offer[data-trade-tone="confirmed"]').getByText('Confirmada').waitFor();
    assert.equal(commands.find(c=>c.action==='trade.confirm').payload.expectedOfferVersion,3);
    assert.equal(commands.find(c=>c.action==='message.send').payload.targetId,peer.id);
    await page.setViewportSize({width:430,height:860});
    await page.waitForFunction(()=>document.querySelector('.social-mode .dialog')?.getBoundingClientRect().width<430);
    const fits=await page.locator('.social-content').evaluate(el=>el.scrollWidth<=el.clientWidth+2);assert(fits,'Social content must fit mobile width');
    await screenshot('06-social-mobile.png');
    completed=true;
    await page.locator('.trade-outcome[data-trade-tone="confirmed"]').getByText('Troca concluída').waitFor();
    await page.getByText('Histórico de trocas',{exact:true}).click();
    await page.locator('.social-receipt').getByText('Lia do Farol',{exact:false}).first().waitFor();
    completed=false;
    accepted=false;
    await page.locator('.trade-invite').getByRole('button',{name:'Recusar',exact:true}).waitFor();
    await page.getByRole('button',{name:'Aceitar',exact:true}).click();
    await page.getByRole('button',{name:'Cancelar troca',exact:true}).click();
    await page.locator('.trade-outcome[data-trade-tone="closed"]').getByText('Negociação encerrada').waitFor();
    assert.deepEqual(errors,[]);assert.deepEqual(faults,[]);
    console.log('Social no Chromium: sete acessos, retrato real, chat e leitura, resgate, oferta/versão, duas etapas de confirmação.');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
