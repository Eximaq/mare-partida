/* BFF session for the original game. No demo storage, provider tokens or client rewards. */
(function (root) {
  "use strict";
  const key = "mare-game-pending-v1",
    classes = [
      "sword",
      "brawler",
      "gunner",
      "rogue",
      "cyborg",
      "strategist",
      "healer",
    ];
  const attributes = [
      "strength",
      "dexterity",
      "vitality",
      "intelligence",
      "spirit",
    ],
    items = ["dock-scrap-v1", "training-weapon-v1", "dock-vest-v1"];
  const cosmeticSlots=['head','coat','legs','gloves','boots','weapon'];
  const originalSlots=['head','necklace','coat','legs','boots','weapon','cloak','gloves','ring','belt','charm','akuma_no_mi','visual_completo'];
  const instanceId=v=>typeof v==='string'&&/^[a-zA-Z0-9:-]{1,80}$/.test(v);
  function validHuntLoot(value){
    return !!value&&typeof value==='object'&&!Array.isArray(value)
      &&Object.keys(value).sort().join()==='action,minPotential,rarities'
      &&['off','dismantle','sell'].includes(value.action)
      &&Number.isInteger(value.minPotential)&&value.minPotential>=0&&value.minPotential<=100
      &&Array.isArray(value.rarities)&&value.rarities.length<=6&&new Set(value.rarities).size===value.rarities.length
      &&value.rarities.every(r=>['common','uncommon','rare','epic','legendary','supreme'].includes(r));
  }
  function validForge(op){
    if(!op||typeof op!=='object'||!Number.isSafeInteger(op.expectedSeq)||op.expectedSeq<0)return false;
    const fields={repair:['itemId','quote'],repairAll:['quote'],formEpicWeapon:[],formLegendaryWeapon:[],dismantle:['itemIds'],upgrade:['itemId'],imbue:['itemId','pearlItemId','socket'],remove:['itemId','socket'],fuse:['itemIds'],fuseEquipment:['itemIds','slot'],transfer:['itemId','targetItemId','medalItemId'],reforge:['itemId'],reforgeLine:['itemId','line']}[op.type];
    const optional=op.type==='upgrade'?['successItemId','protectionItemId'].filter(key=>Object.hasOwn(op,key)):[];
    if(!fields||Object.keys(op).sort().join()!==['type','expectedSeq',...fields,...optional].sort().join())return false;
    if(op.type==='repair'||op.type==='repairAll'){
      const q=op.quote;
      return (op.type==='repairAll'||instanceId(op.itemId)) && Array.isArray(q)&&q.length>=1&&q.length<=(op.type==='repair'?1:11)
        && q.every(r=>r&&Object.keys(r).sort().join()==='cost,id'&&instanceId(r.id)&&Number.isSafeInteger(r.cost)&&r.cost>0&&r.cost<=1_000_000_000)
        && new Set(q.map(r=>r.id)).size===q.length;
    }
    const batchSize=op.type==='dismantle'?[1,250]:op.type==='fuseEquipment'?[5,6]:[5,5];
    return [...fields,...optional].every(k=>k==='itemIds'?Array.isArray(op[k])&&op[k].length>=batchSize[0]&&op[k].length<=batchSize[1]&&new Set(op[k]).size===op[k].length&&op[k].every(instanceId):k==='slot'?originalSlots.includes(op[k]):k==='socket'||k==='line'?Number.isInteger(op[k])&&op[k]>=0&&op[k]<=(k==='socket'?4:7):instanceId(op[k]));
  }
  function validProfessionDailyAction(action){
    if(!action||typeof action!=='object'||Array.isArray(action))return false;
    const keys=Object.keys(action).sort().join();
    const integer=(value,max)=>Number.isInteger(value)&&value>=0&&value<=max;
    const item=value=>typeof value==='string'&&/^[a-z][a-z0-9-]{0,39}$/.test(value);
    if(['seal','execute','serve','undo','confirm'].includes(action.type))return keys==='type';
    if(action.type==='place')return keys==='item,slot,type'&&integer(action.slot,2)&&item(action.item);
    if(action.type==='order')return keys==='order,type,unit'&&integer(action.unit,2)&&['advance','protect','retreat'].includes(action.order);
    if(['ingredient','remove'].includes(action.type))return keys==='item,type'&&item(action.item);
    if(action.type==='cook')return keys==='heat,type'&&integer(action.heat,100);
    if(action.type==='fit')return keys==='piece,rotation,slot,type'&&integer(action.slot,2)&&item(action.piece)&&integer(action.rotation,3);
    return action.type==='sail'&&keys==='cell,type'&&integer(action.cell,34);
  }
  function validIntent(action, p) {
    if (!p || typeof p !== "object" || Array.isArray(p)) return false;
    const keys = Object.keys(p).sort().join();
    if(action==='dailyLogin.claim')return keys==='';
    const socialId=v=>typeof v==='string'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(v);
    if(action==='chronicles.execute'){
      if(p.op==='prepare')return keys==='guardianId,op'&&['benn-beckman','bon-clay','enel','franky','brook','eustass-kid','marco'].includes(p.guardianId);
      if(p.op==='ready')return keys==='nonce,op,ready'&&socialId(p.nonce)&&typeof p.ready==='boolean';
      if(p.op==='start')return keys==='nonce,op'&&socialId(p.nonce);
      return ['leave','return'].includes(p.op)&&keys==='op';
    }
    if(action==='duel.execute'){
      if(p.op==='invite')return keys==='op,rules,targetId'&&socialId(p.targetId)&&!!p.rules&&typeof p.rules==='object'&&!Array.isArray(p.rules)&&Object.keys(p.rules).sort().join()==='allowAkuma,allowPotions'&&typeof p.rules.allowAkuma==='boolean'&&typeof p.rules.allowPotions==='boolean';
      if(p.op==='respond')return keys==='accept,inviteId,op'&&socialId(p.inviteId)&&typeof p.accept==='boolean';
      if(p.op==='cancel')return keys==='inviteId,op'&&socialId(p.inviteId);
      if(p.op==='attack')return keys==='op,targetId'&&socialId(p.targetId);
      return p.op==='leave'&&keys==='op';
    }
    if(action==='profession.service'){
      if(p.op==='change')return keys==='itemId,op,profession'&&instanceId(p.itemId)&&['doctor','cook','carpenter','navigator','command'].includes(p.profession);
      const fields={brew:'kind,op,quantity,tier',priority:'kind,op,order',buyPotion:'kind,op,quantity,tier,total',prepare:'attribute,op,quantity',buyMeal:'attribute,op,power,quantity,total',eat:'attribute,op,power,replace',request:'op,owner',authorize:'op,order,weapon',offer:'kind,op,order',accept:'op,order',cancel:'op,order',insert:'op,pearl,weapon',close:'adjustment,op,weapon'};
      return fields[p.op]===keys&&(!('quantity'in p)||Number.isInteger(p.quantity)&&p.quantity>0&&p.quantity<=9999)
       &&(!('total'in p)||Number.isSafeInteger(p.total)&&p.total>0)
       &&(!('weapon'in p)||instanceId(p.weapon))&&(!('owner'in p)||socialId(p.owner))
       &&(!('order'in p)||(p.op==='priority'?Array.isArray(p.order)&&p.order.length>0&&p.order.length<=3&&new Set(p.order).size===p.order.length&&p.order.every(x=>[1,2,3].includes(x)):socialId(p.order)));
    }
    if(action==='profession.daily.start')return keys==='';
    if(action==='profession.daily.step')return keys==='action,attemptId,sequence'&&socialId(p.attemptId)
      &&Number.isInteger(p.sequence)&&p.sequence>=0&&p.sequence<256&&validProfessionDailyAction(p.action);
    if(action==='profession.daily.finish')return socialId(p.attemptId)&&(keys==='attemptId'||keys==='actions,attemptId'
      &&Array.isArray(p.actions)&&p.actions.length>=1&&p.actions.length<=256&&p.actions.every(validProfessionDailyAction));
    const namedInvite=(keys==='targetId'&&socialId(p.targetId))||(keys==='name'&&typeof p.name==='string'&&p.name.trim().length>0&&p.name.length<=40);
    if(action==='coliseu.execute'){
      if(p.op==='challenge')return keys==='hallId,op,opponentId'&&socialId(p.hallId)&&socialId(p.opponentId);
      return p.op==='claim'&&keys==='op,seasonId'&&typeof p.seasonId==='string'&&/^coliseu-[1-9][0-9]{0,6}$/.test(p.seasonId);
    }
    if(action==='godValley.execute'){
      if(['register','unregister','leave'].includes(p.op))return keys==='op';
      return p.op==='buy'&&keys==='branch,op'&&['armament','observation'].includes(p.branch);
    }
    if(action==='war.execute'){
      const required={roster:'members',attack:'members,territory',garrison:'members,territory',withdraw:'members,territory',
        confirm:'territory',cancel:'territory','ally-offer':'target','ally-accept':'target','support-accept':'members,target',ready:'target'};
      if(!['presence','register','roster','ally-offer','ally-accept','ally-break','attack','garrison','confirm','withdraw','cancel','support-accept','ready'].includes(p.op))return false;
      const fields=Object.keys(p).filter(k=>k!=='op'&&k!=='support').sort().join();
      return fields===(required[p.op]??'')&&(p.support===undefined||typeof p.support==='boolean'&&['attack','garrison'].includes(p.op))
        &&(p.members===undefined||Array.isArray(p.members)&&p.members.length>=1&&p.members.length<=12&&p.members.every(socialId))
        &&(p.territory===undefined||['dawn','shells','orange','syrup','rare-animals','conomi','kumate','sixis','loguetown'].includes(p.territory))
        &&(p.target===undefined||typeof p.target==='string'&&/^[a-z0-9-]{1,64}$/.test(p.target));
    }
    if(action==='weeklyBoss.execute'){
      const version=v=>Number.isSafeInteger(v)&&v>0;
      const admiralKeys=required=>Object.hasOwn(p,'bossId')
        ? ['akainu','aokiji','kizaru'].includes(p.bossId)&&keys===['bossId',...required].sort().join()
        : keys===required.sort().join();
      if(['leave','join-swords'].includes(p.op))return keys==='op';
      if(p.op==='test')return admiralKeys(['op']);
      if(p.op==='activate')return admiralKeys(['op','revision'])&&version(p.revision);
      if(p.op==='join')return keys==='eventId,op'&&socialId(p.eventId);
      if(p.op==='cancel')return keys==='eventId,op,version'&&socialId(p.eventId)&&version(p.version);
      if(p.op==='configure'){
        const c=p.config,q=c?.profile;
        const required={speed:[1,240],reach:[24,160],attackSec:[2/3,30],aoeCooldown:[4,120],aoeWindup:[.8,5],level:[1,1000],leash:[240,1200]};
        const optional={hp:[1,1e9],attack:[1,1e6],defense:[0,1e6],magicDefense:[0,1e6],aoeRadius:[48,240],aoeMultiplier:[.1,10]};
        const limits={...required,...optional};
        const object=v=>v&&typeof v==='object'&&!Array.isArray(v);
        const point=v=>object(v)&&Object.keys(v).sort().join()==='x,y'&&[v.x,v.y].every(n=>Number.isFinite(n)&&n>=0&&n<=100000);
        const whole=(v,max)=>Number.isInteger(v)&&v>=1&&v<=max;
        return admiralKeys(['config','op','revision'])&&version(p.revision)&&object(c)
          &&Object.keys(c).sort().join()==='balanceApproved,durationMinutes,entry,mapId,maxPlayers,minLevel,profile,spawn'
          &&c.mapId==='marineford'&&c.balanceApproved===true&&point(c.spawn)&&point(c.entry)
          &&whole(c.maxPlayers,16)&&whole(c.minLevel,1000)&&whole(c.durationMinutes,180)&&object(q)
          &&Object.keys(required).every(k=>Object.hasOwn(q,k))
          &&Object.entries(q).every(([k,n])=>Object.hasOwn(limits,k)&&Number.isFinite(n)&&n>=limits[k][0]&&n<=limits[k][1]
            &&(!['hp','level'].includes(k)||Number.isInteger(n)));
      }return false;
    }
    if(['party.invite','crew.invite','trade.invite'].includes(action))return namedInvite;
    if(['friend.request','friend.remove'].includes(action))return keys==='targetId'&&socialId(p.targetId);
    if(action==='friend.respond')return keys==='accept,requestId'&&socialId(p.requestId)&&typeof p.accept==='boolean';
    if(action==='friend.cancel')return keys==='requestId'&&socialId(p.requestId);
    if(action==='contact.block')return keys==='blocked,targetId'&&socialId(p.targetId)&&typeof p.blocked==='boolean';
    const validMessageId=v=>typeof v==='string'&&/^[1-9][0-9]{0,18}$/.test(v)&&BigInt(v)<=9223372036854775807n;
    if(action==='message.send')return Object.keys(p).every(k=>['body','targetId','replyTo','mentionTarget'].includes(k))&&socialId(p.targetId)&&typeof p.body==='string'&&p.body.trim().length>0&&p.body.trim().length<=500&&
      (p.replyTo===undefined||validMessageId(p.replyTo))&&(p.mentionTarget===undefined||typeof p.mentionTarget==='boolean');
    if(action==='message.read')return keys==='targetId,throughId'&&socialId(p.targetId)&&typeof p.throughId==='string'&&/^[1-9][0-9]{0,18}$/.test(p.throughId)&&BigInt(p.throughId)<=9223372036854775807n;
    if(['mail.read','mail.claim','mail.archive'].includes(action))return keys==='mailId'&&socialId(p.mailId);
    if(['mail.claim-all','mail.archive-claimed'].includes(action))return keys==='';
    if(action==='trade.respond')return keys==='accept,tradeId'&&socialId(p.tradeId)&&typeof p.accept==='boolean';
    if(action==='trade.cancel')return keys==='tradeId'&&socialId(p.tradeId);
    if(['trade.offer','trade.lock','trade.confirm'].includes(action)){
      if(!socialId(p.tradeId)||!Number.isSafeInteger(p.expectedOfferVersion)||p.expectedOfferVersion<0)return false;
      if(action==='trade.offer')return keys==='expectedOfferVersion,itemId,quantity,tradeId'&&instanceId(p.itemId)&&Number.isSafeInteger(p.quantity)&&p.quantity>=0&&p.quantity<=99999;
      return action==='trade.lock'?keys==='expectedOfferVersion,locked,tradeId'&&typeof p.locked==='boolean':keys==='expectedOfferVersion,tradeId';
    }
    if(action==='market.execute'){
      const whole=(v,max)=>Number.isSafeInteger(v)&&v>=1&&v<=max;
      const amount=v=>whole(v,1000000000000), version=v=>whole(v,2147483647);
      const has=(name)=>Object.hasOwn(p,name);
      const shape=(required,optional=[])=>required.every(has)&&Object.keys(p).every(name=>required.includes(name)||optional.includes(name));
      if(p.kind==='savings_deposit'||p.kind==='savings_withdraw')return keys==='amount,kind'&&amount(p.amount);
      if(p.kind==='exchange_publish')return shape(['kind','offered','berry','kairoseki'])&&['berry','kairoseki'].includes(p.offered)&&amount(p.berry)&&amount(p.kairoseki);
      if(p.kind==='exchange_accept')return shape(['kind','listingId','version','lots'])&&socialId(p.listingId)&&version(p.version)&&amount(p.lots);
      if(p.kind==='exchange_cancel')return shape(['kind','listingId','version'])&&socialId(p.listingId)&&version(p.version);
      if(p.kind==='market_publish'){
        const base=['kind','itemId','quantity','mode','hours'];
        if(has('currency')&&!['berry','kairoseki'].includes(p.currency))return false;
        if(!instanceId(p.itemId)||!whole(p.quantity,99999)||![24,48,72].includes(p.hours)||(has('feeBps')&&![1000,1500].includes(p.feeBps)))return false;
        if(p.mode==='direct')return shape([...base,'price'],['feeBps','currency'])&&amount(p.price);
        return p.mode==='auction'&&shape([...base,'minOffer'],['feeBps','buyNow','currency'])&&amount(p.minOffer)&&(!has('buyNow')||amount(p.buyNow)&&p.buyNow>=p.minOffer);
      }
      if(p.kind==='market_collect_all')return keys==='kind';
      if(p.kind==='market_collect')return keys==='kind,saleId'&&socialId(p.saleId);
      if(p.kind==='market_read_notices')return keys==='kind,noticeIds'&&Array.isArray(p.noticeIds)&&p.noticeIds.length>0&&p.noticeIds.length<=50&&p.noticeIds.every(socialId);
      if(!socialId(p.listingId)||!version(p.version))return false;
      const listing=['kind','listingId','version'];
      if(p.kind==='market_cancel')return shape(listing);
      if(p.kind==='market_buy')return shape([...listing,'amount'])&&amount(p.amount);
      if(p.kind==='market_offer')return shape([...listing,'amount'],['proposalId','proposalVersion'])&&amount(p.amount)&&(!has('proposalVersion')||version(p.proposalVersion))&&(!has('proposalId')||socialId(p.proposalId));
      return ['market_withdraw','market_reject','market_accept'].includes(p.kind)&&shape([...listing,'proposalId','proposalVersion'])&&socialId(p.proposalId)&&version(p.proposalVersion);
    }
    if(action.startsWith('crew.')){
      const uuid=v=>typeof v==='string'&&/^[0-9a-f-]{36}$/.test(v);
      const whole=(v,max)=>Number.isSafeInteger(v)&&v>=1&&v<=max;
      const policy=['open','approval'].includes(p.policy)&&whole(p.minLevel,1000);
      if(action==='crew.create')return keys==='flag,minLevel,name,policy,tag'&&policy&&typeof p.name==='string'&&p.name.trim().length>=3&&p.name.length<=96&&typeof p.tag==='string'&&/^[a-z0-9]{2,6}$/i.test(p.tag.trim())&&typeof p.flag==='string'&&/^[0-9a-f]{1024}$/.test(p.flag);
      if(action==='crew.rename')return keys==='name'&&typeof p.name==='string'&&p.name.trim().length>=3&&p.name.length<=96;
      if(action==='crew.flag')return keys==='flag'&&typeof p.flag==='string'&&/^[0-9a-f]{1024}$/.test(p.flag);
      if(action==='crew.join'||action==='crew.apply')return keys==='crewId'&&uuid(p.crewId);
      if(action==='crew.respond')return keys==='accept,requestId'&&uuid(p.requestId)&&typeof p.accept==='boolean';
      if(action==='crew.recruitment')return keys==='minLevel,policy'&&policy;
      if(action==='crew.role')return keys==='memberId,role'&&uuid(p.memberId)&&['officer','member'].includes(p.role);
      if(action==='crew.transfer'||action==='crew.kick')return keys==='memberId'&&uuid(p.memberId);
      if(action==='crew.leave')return keys==='';
      if(action==='crew.dissolve')return keys==='confirmed'&&p.confirmed===true;
      if(action==='crew.claim-coins')return keys==='missionId'&&uuid(p.missionId);
      if(action==='crew.buy-fragment')return keys==='';
      if(action==='crew.donate')return keys==='amount'&&whole(p.amount,Number.MAX_SAFE_INTEGER);
      if(action==='crew.upgrade')return keys==='expectedLevel,facility'&&whole(p.expectedLevel,5)&&['hull','infirmary','galley','command','workshop','navigation','warehouse'].includes(p.facility);
      if(action==='crew.appearance')return keys==='appearance'&&['classic','corsair','naval'].includes(p.appearance);
      if(action==='crew.profession')return keys==='profession'&&['doctor','command','cook','carpenter','navigator'].includes(p.profession);
      return false;
    }
    if(action.startsWith('party.')){
      const uuid=v=>typeof v==='string'&&/^[0-9a-f-]{36}$/.test(v);
      if(['party.create','party.leave','party.rejoin'].includes(action))return keys==='';
      if(action==='party.respond')return keys==='accept,inviteId'&&uuid(p.inviteId)&&typeof p.accept==='boolean';
      if(['party.promote','party.kick'].includes(action))return keys==='memberId'&&uuid(p.memberId);
      if(action==='party.member')return keys==='memberId,role'&&uuid(p.memberId)&&['tank','mage','support','dps'].includes(p.role);
      if(action==='party.preferences')return keys==='autoFollow'&&typeof p.autoFollow==='boolean';
      if(action==='party.configure')return ['targetPolicy','lootMemberId','lootMemberId,targetPolicy'].includes(keys)&&(!Object.hasOwn(p,'targetPolicy')||['varied','same','lowest_hp'].includes(p.targetPolicy))&&(!Object.hasOwn(p,'lootMemberId')||p.lootMemberId===null||p.lootMemberId==='random'||uuid(p.lootMemberId));
      if(action==='party.prepare')return keys==='destination,kind'&&['hunt','dungeon'].includes(p.kind)&&typeof p.destination==='string'&&/^[a-z0-9-]{1,40}$/.test(p.destination);
      if(action==='party.ready')return keys==='nonce,ready'&&uuid(p.nonce)&&typeof p.ready==='boolean';
      if(action==='party.start')return keys==='nonce'&&uuid(p.nonce);return false;
    }
    if(action==='cosmetics.claim-demo')return keys==='';
    if(action==='cosmetics.equip')return keys==='cosmeticId'&&typeof p.cosmeticId==='string'&&p.cosmeticId.length<=60&&/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(p.cosmeticId);
    if(action==='cosmetics.unequip')return keys==='slot'&&cosmeticSlots.includes(p.slot);
    if(action==='lobby.channel')return keys==='channelId'&&Number.isInteger(p.channelId)&&p.channelId>=1&&p.channelId<=4096;
    if(action==='profile.title')return keys==='titleId'&&typeof p.titleId==='string'&&/^[a-z][a-z0-9_-]{0,63}$/.test(p.titleId);
    if(action==='profile.rename'){
      if(keys!=='name'||typeof p.name!=='string')return false;
      const name=p.name.normalize('NFC').trim();
      return name.length>0&&name.length<=40&&/^[\p{L}\p{N}][\p{L}\p{M}\p{N} '\-]*$/u.test(name)&&[...new Intl.Segmenter('pt-BR',{granularity:'grapheme'}).segment(name)].length<=12;
    }
    if(action==='profile.change-class')return keys==='classId,itemId'&&instanceId(p.itemId)&&classes.includes(p.classId);
    if(action==='profile.change-faction')return keys==='factionId,itemId'&&instanceId(p.itemId)&&['pirate','marine','revolutionary','government'].includes(p.factionId);
    if(action==='profile.appearance'){
      const a=p.appearance,appearanceOK=a&&typeof a==='object'&&!Array.isArray(a)&&Object.keys(a).sort().join()==='eyeColor,eyeStyle,gender,hairColor,hairStyle,skinColor,skinStyle,version'&&a.version===1&&Object.entries(a).every(([k,v])=>k==='version'||typeof v==='string'&&/^[a-z-]{1,30}$/.test(v));
      return !!appearanceOK&&keys==='appearance';
    }
    if(action==='profile.preferences')return Object.keys(p).length>0&&Object.entries(p).every(([k,v])=>k==='profileBanner'?['ocean','ember','forest'].includes(v):k==='huntLoot'?validHuntLoot(v):k==='healThreshold'?Number.isFinite(v)&&v>=.25&&v<=.9:['healthPotionPercent','manaPotionPercent'].includes(k)?Number.isInteger(v)&&v>=1&&v<=100:['hideItems','hideHeadgear','autoHealthPotion','autoManaPotion'].includes(k)&&typeof v==='boolean');
    if(action==='fruit.register')return keys==='itemId'&&typeof p.itemId==='string'&&p.itemId.length>0&&p.itemId.length<=80;
    if(action==='fruit.transform')return keys==='enabled'&&typeof p.enabled==='boolean';
    if(action==='fruit.move')return keys==='x,y'&&['x','y'].every(k=>Number.isFinite(p[k])&&p[k]>=0&&p[k]<=100000);
    if(action==='fruit.cast')return (keys==='key'||keys==='key,point')&&['1','2','3'].includes(p.key)&&(!p.point||Object.keys(p.point).sort().join(',')==='x,y'&&['x','y'].every(k=>Number.isFinite(p.point[k])&&p.point[k]>=0&&p.point[k]<=100000));
    if(action==='hierarchy.promote')return keys==='expectedTier'&&Number.isInteger(p.expectedTier)&&p.expectedTier>=1&&p.expectedTier<=7;
    if(action==='swords.activate')return keys==='swordId'&&typeof p.swordId==='string'&&/^[a-z][a-z0-9-]{0,63}$/.test(p.swordId);
    if(action==='haki.unlock')return keys==='itemId'&&instanceId(p.itemId);
    if(action==='haki.toggle')return keys==='branch'&&['armament','observation'].includes(p.branch);
    if(action==='haki.configure')return keys==='branch,enabled'&&['armament','observation'].includes(p.branch)&&typeof p.enabled==='boolean';
    if(action==='haki.cast')return keys==='';
    if(action==='haki.invest')return keys==='expectedSeq,nodeId'&&Number.isSafeInteger(p.expectedSeq)&&p.expectedSeq>=0&&['coating','hardening','guard','imbuement','emission','armament-final','perception','anticipation','intent','serenity','future','observation-final','presence','resolve','pressure','conqueror-final'].includes(p.nodeId);
    if(['dungeon.enter','dungeon.claim'].includes(action))return keys==='dungeonId'&&['alvida','morgan','buggy','kuro','krieg','arlong','smoker','wapol','crocodile','rob-lucci','gecko-moria','kuma','kizaru','hancock','magellan','ace','aokiji','akainu'].includes(p.dungeonId);
    if(action==='dungeon.craft')return (keys==='expectedSeq'||keys==='expectedSeq,rank'&&['E','D','C','B','A','S'].includes(p.rank))&&Number.isSafeInteger(p.expectedSeq)&&p.expectedSeq>=0;
    if(action==='dungeon.acknowledge')return keys==='itemId'&&instanceId(p.itemId);
    if(['prison.prepare','prison.enter','prison.claim'].includes(action))return keys==='floor'&&Number.isInteger(p.floor)&&p.floor>=1&&p.floor<=100;
    if(action==='talents.reset'||action==='attributes.reset')return keys==='itemId'&&instanceId(p.itemId);
    if(action==='talents.commit'){
      const b=p.build;return keys==='build'&&b&&typeof b==='object'&&!Array.isArray(b)&&Object.keys(b).sort().join()==='keystone,nodes,ultimate'&&b.nodes&&typeof b.nodes==='object'&&!Array.isArray(b.nodes)&&Object.keys(b.nodes).length<=16&&Object.entries(b.nodes).every(([id,n])=>/^(?:(sword|brawler|gunner|rogue|cyborg|strategist|healer)-[0-2]-[0-4]|gunner-2-5)$/.test(id)&&Number.isInteger(n)&&n>=0&&n<=10)&&[b.keystone,b.ultimate].every(v=>v===null||typeof v==='string'&&/^[a-zA-Z]{1,32}$/.test(v));
    }
    if(action==='achievement.claim')return keys==='achievementId'&&["kills-0", "kills-1", "kills-2", "kills-3", "floors-0", "floors-1", "floors-2", "floors-3", "coins-0", "coins-1", "coins-2", "level-0", "level-1", "level-2", "level-3", "level-4", "power-0", "power-1", "power-2", "power-3", "power-4", "fruits-0", "fruits-1", "awakenings-0", "observation-0", "armament-0", "conqueror-0", "hakiMastery-0", "islands-0", "fastTravel-0", "bounties-0"].includes(p.achievementId);
    if(action==='contract.claim'){
      if(keys!=='contractId'||typeof p.contractId!=='string')return false;
      if(['crab','bandit','boss','dawn-patrol','dawn-clear','conchas-patrol','conchas-clear','orange-patrol','orange-clear','rare-patrol','daily-reward','weekly-reward'].includes(p.contractId))return true;
      const period=/^(daily|weekly)-mission-/.exec(p.contractId)?.[1];
      if(!period)return false;
      const catalog=typeof module!=='undefined'&&module.exports?require('../../contract-system.js'):root.MareContracts;
      return catalog?.periodMissions(period).some(mission=>mission.id===p.contractId)??false;
    }
    if(['battle.start','battle.first'].includes(action))return keys==='';
    if(action==='battle.auto')return keys==='enabled'&&typeof p.enabled==='boolean';
    if(action==='battle.target')return keys==='targetId'&&(p.targetId===null||typeof p.targetId==='string'&&/^[a-f0-9-]{36}$/.test(p.targetId));
    if(action==='battle.skill')return keys==='index'&&Number.isInteger(p.index)&&p.index>=0&&p.index<=1;
    if(['world.initialize','world.return'].includes(action))return keys==='';
    if(action==='world.stop')return keys===''||keys==='targetId'&&(p.targetId===null||socialId(p.targetId));
    if(action==='world.move')return (keys==='x,y'||keys==='targetId,x,y'&&(p.targetId===null||socialId(p.targetId)))&&['x','y'].every(k=>Number.isFinite(p[k])&&p[k]>=0&&p[k]<=100000);
    if(action==='world.travel')return keys==='islandId'&&typeof p.islandId==='string'&&/^[a-z0-9-]{1,40}$/.test(p.islandId);
    if(['items.initialize','items.buy-coby','items.buy-transfer-medal'].includes(action))return keys==='';
    if(action==='attributes.build')return keys==='automatic,profile'&&['brawler','sword','gunner','rogue','cyborg','strategist','healer'].includes(p.profile)&&typeof p.automatic==='boolean';
    if(action==='attributes.distribute')return keys==='count,profile'&&['brawler','sword','gunner','rogue','cyborg','strategist','healer'].includes(p.profile)&&Number.isInteger(p.count)&&p.count>0&&p.count<=1000000;
    if(action==='items.split')return keys==='itemId,quantity'&&instanceId(p.itemId)&&Number.isSafeInteger(p.quantity)&&p.quantity>0&&p.quantity<99999;
    if(action==='items.merge')return instanceId(p.itemId)&&(keys==='itemId'||keys==='itemId,targetId'&&instanceId(p.targetId)&&p.targetId!==p.itemId);
    if(action==='items.lock-batch')return keys==='itemIds,locked'&&typeof p.locked==='boolean'&&Array.isArray(p.itemIds)&&p.itemIds.length>0&&p.itemIds.length<=250&&new Set(p.itemIds).size===p.itemIds.length&&p.itemIds.every(instanceId);
    if(action==='items.sell-batch')return keys==='items'&&Array.isArray(p.items)&&p.items.length>0&&p.items.length<=250&&new Set(p.items.map(i=>i?.itemId)).size===p.items.length&&p.items.every(i=>i&&Object.keys(i).sort().join()==='itemId,quantity,unitPrice'&&instanceId(i.itemId)&&Number.isInteger(i.quantity)&&i.quantity>0&&i.quantity<=99999&&Number.isInteger(i.unitPrice)&&i.unitPrice>=0&&i.unitPrice<=1000000000);
    const potionKind=()=>!Object.hasOwn(p,'kind')||['health','mana'].includes(p.kind);
    if(action==='potions.buy')return ['', 'kind', 'quantity', 'kind,quantity'].includes(keys)&&potionKind()&&(!Object.hasOwn(p,'quantity')||Number.isInteger(p.quantity)&&p.quantity>=1&&p.quantity<=9999);
    if(action==='potions.use')return ['', 'kind'].includes(keys)&&potionKind();
    if(action==='referral.claim')return keys==='milestone'&&[5,10,20].includes(p.milestone);
    if(action==='kairoseki.buy')return keys==='product'&&['xp-1h','drop-1h','vip-7d','vip-30d','change-class','change-faction','change-profession','reset-talents','reset-attributes'].includes(p.product);
    if(['items.open-box','items.use-xp-boost','items.use-drop-boost'].includes(action))return (keys==='itemId'||keys==='itemId,quantity'&&Number.isInteger(p.quantity)&&p.quantity>=1&&p.quantity<=250)&&instanceId(p.itemId);
    if(action==='items.store'&&keys==='itemIds')return Array.isArray(p.itemIds)&&p.itemIds.length>0&&p.itemIds.length<=250&&new Set(p.itemIds).size===p.itemIds.length&&p.itemIds.every(instanceId);
 if(['items.equip','items.sell','items.store','items.withdraw'].includes(action))return keys==='itemId'&&instanceId(p.itemId);
    if(action==='items.lock')return keys==='itemId,locked'&&instanceId(p.itemId)&&typeof p.locked==='boolean';
    if(action==='items.unequip')return keys==='slot'&&originalSlots.includes(p.slot);
    if(action==='forge.execute')return keys==='operation'&&validForge(p.operation);

    if (
      [
        "journey.begin",
        "hunt.begin",
        "hunt.claim",
        "combat.begin",
        "combat.attack",
        "combat.claim",
        "state.sync",
      ].includes(action)
    )
      return keys === "";
    if (["inventory.buy", "inventory.sell"].includes(action))
      return (
        keys === "itemId,quantity" &&
        items.includes(p.itemId) &&
        Number.isInteger(p.quantity) &&
        p.quantity >= 1 &&
        p.quantity <= 100
      );
    if (action === "equipment.equip")
      return keys === "itemId" && items.slice(1).includes(p.itemId);
    if (action === "equipment.unequip")
      return keys === "slot" && ["weapon", "armor"].includes(p.slot);
    return (
      action === "attributes.allocate" &&
      keys === "allocation" &&
      p.allocation &&
      Object.keys(p.allocation).sort().join() ===
        attributes.slice().sort().join() &&
      attributes.every(
        (k) =>
          Number.isInteger(p.allocation[k]) &&
          p.allocation[k] >= 0 &&
          p.allocation[k] <= 2147483647,
      ) &&
      attributes.reduce((sum, k) => sum + p.allocation[k], 0) > 0 &&
      attributes.reduce((sum, k) => sum + p.allocation[k], 0) <= 2147483647
    );
  }
  function mergePartyMotion(full,motion){
    if(!motion)return full?null:full;
    if(!full||!!full.group!==!!motion.group)return null;
    if(!motion.group)return full;
    const a=full.group,b=motion.group,ids=v=>v.members.map(m=>m.id).sort().join(',');
    if(a.id!==b.id||!Array.isArray(b.members)||ids(a)!==ids(b))return null;
    return {...full,group:{...a,...b,members:b.members.map(m=>({...a.members.find(old=>old.id===m.id),...m}))}};
  }
  function createSession({
    fetch,
    storage,
    restoreGrant = false,
    uuid = () => root.crypto.randomUUID(),
    now = () => Date.now(),
    monotonic = () => root.performance.now(),
  }) {
    let data = null,
      control = null,
      pending = null,
      busy = false,
      available = false,
      renewing = null,
      readVersion = 0;
    let fullReadVersion=0;
    let networkSample=null;
    let recoveryTimer=null, recoveryDelay=500, completion=null, recoveredError=null;
    function finishIntent(receipt,error,{keepSaved=false}={}){
      clearTimeout(recoveryTimer);recoveryTimer=null;recoveryDelay=500;
      pending=null;
      if(!keepSaved)storage.removeItem(key);
      const waiting=completion;completion=null;
      if(error)waiting?.reject(error);else waiting?.resolve(receipt);
    }
    function scheduleRecovery(){
      if(!pending||busy||recoveryTimer!==null||!data?.character)return;
      recoveryTimer=setTimeout(()=>{
        recoveryTimer=null;
        void recoverPending().catch(()=>{});
      },recoveryDelay);
      recoveryDelay=Math.min(10000,recoveryDelay*2);
      recoveryTimer.unref?.();
    }
    let csrfCache=null,csrfFlight=null,csrfGeneration=0;
    const clearCsrf=()=>{csrfGeneration++;csrfCache=null;csrfFlight=null;};
    function csrfToken(){
      if(csrfCache&&now()<csrfCache.until)return Promise.resolve(csrfCache.token);
      if(csrfFlight)return csrfFlight;
      const generation=csrfGeneration;
      const flight=api('/v1/auth/csrf').then(result=>{
        if(generation!==csrfGeneration)throw fault('session_changed');
        csrfCache={token:result.csrfToken,until:now()+30000};return result.csrfToken;
      }).finally(()=>{if(csrfFlight===flight)csrfFlight=null;});
      csrfFlight=flight;return flight;
    }
    const listeners = new Set();
    const notify = () => {
      for (const fn of listeners) {
        try { fn(); } catch (error) { root.reportError ? root.reportError(error) : console.error(error); }
      }
    };
    const discard = () => {
      finishIntent(undefined,fault("session_changed"));
    };
    const fault = (code) => Object.assign(new Error(code), { code });
    let chatEntry=null;
    async function api(path, payload, observeHeaders) {
      const headers = {},
        options = { cache: "no-store", signal: AbortSignal.timeout(10000), headers };
      if(chatEntry&&/\/port-chat([/?]|$)/.test(path))headers["x-mare-chat-entry"]=chatEntry;
      if (payload !== undefined) {
        const csrf = await csrfToken();
        headers["content-type"] = "application/json";
        headers["x-csrf-token"] = csrf;
        Object.assign(options, {
          method: "POST",
          headers,
          body: JSON.stringify(payload),
        });
      }
      const response = await fetch(path, options);
      observeHeaders?.(response);
      const result = response.status === 204 ? {} : await response.json();
      // Cookie changes invalidate the binding, including an uncertain reset.
      if(payload!==undefined&&path.startsWith('/v1/auth/'))clearCsrf();
      if (!response.ok) {
        if(response.status===401||result.error==='csrf_rejected')clearCsrf();
        if (response.status === 401) {
          chatEntry=null;
          networkSample = null;
          available = false;
          data = null;
          control = null;
          readVersion++;
          finishIntent(undefined,fault(result.error||"session_expired"),{keepSaved:true});
          notify();
        }
        throw Object.assign(fault(result.error || "unavailable"), {
          status: response.status,
        });
      }
      if(path==="/v1/me"&&result.chatEntry&&!chatEntry)chatEntry=result.chatEntry;
      if(path==="/v1/auth/logout")chatEntry=null;
      return result;
    }
    function validate(me, online) {
      if (!me.character) return;
      const c = me.character,
        s = online?.state;
      if (
        !/^[a-f0-9-]{36}$/.test(c.id) ||
        !classes.includes(c.classId) ||
        typeof c.name !== "string" ||
        !s ||
        s.characterId !== c.id ||
        !Number.isSafeInteger(s.version) ||
        s.version < 0 ||
        !Number.isInteger(s.level) ||
        s.level < 1 ||
        s.level > 2147483647 ||
        !/^\d{1,19}$/.test(s.gold) ||
        !/^\d{1,19}$/.test(s.experience)
      )
        throw fault("invalid_server_state");
    }
    function beginStateRead() {
      const started=monotonic();
      let headersAt=started,serverMs=null;
      return {headers(response){
        headersAt=monotonic();
        const duration=/(?:^|,)\s*app;dur=(\d+(?:\.\d+)?)(?:\s*(?:,|$))/.exec(response.headers?.get('Server-Timing')||'');
        if(duration)serverMs=Number(duration[1]);
      },sample(previous,simulationAgeMs){
        const at=monotonic();
        return {rttMs:Math.max(0,at-started),headersMs:Math.max(0,headersAt-started),bodyMs:Math.max(0,at-headersAt),serverMs,
          simulationAgeMs:Number.isFinite(simulationAgeMs)?simulationAgeMs:null,at,intervalMs:previous?Math.max(0,at-previous.at):null};
      }};
    }
    async function read(snapshotOnly=false) {
      const revision = ++readVersion;
      fullReadVersion++;
      let me, online;
      try {
        me = snapshotOnly&&data?.character ? {character:data.character} : await api("/v1/me");
        const measure=beginStateRead();
        online = me.character
          ? await api(`/v1/characters/${me.character.id}/online-state`,undefined,measure.headers)
          : null;
        validate(me, online);
        if(revision===readVersion){
          const same=data?.character?.id===me.character?.id;
          networkSample=online?measure.sample(same?networkSample:null,online.simulationAgeMs):null;
        }
      } catch (error) {
        if (revision === readVersion) {
          available = false;
          notify();
        }
        throw error;
      }
      if (revision !== readVersion) return;
      if (data?.character?.id !== me.character?.id) {
        clearCsrf();
        control = null;
        if(pending)finishIntent(undefined,fault("session_changed"),{keepSaved:true});
      }
      data = { character: me.character&&online?.profile?.identity ? {...me.character,...online.profile.identity} : me.character ?? null, online };
      available = true;
      if (!pending && me.character) {
        try {
          const saved = JSON.parse(storage.getItem(key) || "null");
          if (
            saved &&
            saved.characterId === me.character.id &&
            /^[a-f0-9-]{36}$/.test(saved.requestId) &&
            Number.isSafeInteger(saved.expectedVersion) &&
            saved.expectedVersion >= 0 &&
            validIntent(saved.action, saved.payload)
          )
            pending = saved;
          else if (saved) discard();
        } catch {
          discard();
        }
      }
      scheduleRecovery();
      notify();
      return data;
    }
    let frameFlight=null,commandReadFlight=null;
    async function readFrame(){
      // A complete command reconciliation owns the next state/version. Polling
      // joins it instead of invalidating it with a partial or discarded frame.
      if(commandReadFlight)return commandReadFlight;
      if(![1,2].includes(data?.online?.sync?.protocol))return read(true);
      if(frameFlight)return frameFlight;
      const flight=(async()=>{
        const original=data,revision=++readVersion,fullRevision=fullReadVersion,measure=beginStateRead();
        try{
          const f=await api(`/v1/characters/${original.character.id}/frame`,undefined,measure.headers);
          if(fullRevision!==fullReadVersion||data?.character?.id!==original.character.id)return;
          const current=data;
          if(![1,2].includes(f.protocol)||f.protocol!==current.online.sync.protocol||f.characterId!==current.character.id||!Number.isSafeInteger(f.version)||f.version<0||!Number.isFinite(Date.parse(f.serverNow))||!('world' in f)||!('battle' in f)||!('lobby' in f)||!(f.protocol===2?'partyMotion' in f:'party' in f))throw fault('invalid_server_state');
          // A receipt can arrive after this request started. Reconcile against
          // its current version, so sustained input cannot starve valid frames.
          if(f.version<current.online.state.version||Date.parse(f.world?.serverNow)<Date.parse(current.online.world?.serverNow))return;
          // Persistent inventory/build changes require full state. Active arena
          // frames also carry their own current combat attributes in self.stats.
          const party=f.protocol===2?mergePartyMotion(current.online.party,f.partyMotion):f.party;
          const daily=current.online.contracts?.daily;
          const dailyLogin=current.online.dailyLogin;
          if(f.version!==current.online.state.version&&busy&&pending){
            const room=realtimeIntentRoom(pending),nextRoom=realtimeIntentRoom(pending,f,current.character.id);
            // A frame may see the committed input before its HTTP receipt arrives.
            // Let that receipt reconcile the version instead of racing a full read.
            if(room&&nextRoom?.kind===room.kind&&nextRoom.id===room.id)return;
          }
          if(f.version!==current.online.state.version||(f.protocol===2&&!party)||(daily&&Date.parse(f.serverNow)>=daily.endsAt)||(dailyLogin&&Date.parse(f.serverNow)>=dailyLogin.nextResetAt))return read(true);
          networkSample=measure.sample(networkSample,f.simulationAgeMs);
          let originalInventory=current.online.originalInventory;
          const condition=f.battle?.equipmentCondition;
          if(originalInventory&&condition?.forgeSeq===originalInventory.forgeSeq&&condition.values){
            const equipment={...originalInventory.equipment};
            let changed=false;
            for(const [slot,item] of Object.entries(equipment)){
              const units=item&&condition.values[item.id];
              if(Number.isInteger(units)&&units>=0&&units<=100000&&units!==item.durability){
                equipment[slot]={...item,durability:units};changed=true;
              }
            }
            if(changed)originalInventory={...originalInventory,equipment};
          }
          data={character:current.character,online:{...current.online,originalInventory,world:f.world,battle:f.battle,haki:f.haki??current.online.haki,lobby:f.lobby,party,chronicles:f.chronicles??null,weeklyBoss:f.weeklyBoss??null,godValley:f.godValley??null,duel:f.duel??null,eventAnnouncements:f.eventAnnouncements??null}};
          available=true;scheduleRecovery();notify();return data;
        }catch(error){if(revision===readVersion){available=false;notify();}throw error;}
      })().finally(()=>{if(frameFlight===flight)frameFlight=null;});
      frameFlight=flight;return flight;
    }
    const resumeKey="mare-autonomous-control-v1";
    function savedGrant(id) {
      try {
        const saved=JSON.parse(storage.getItem(resumeKey));
        if(saved?.id===id && Number.isSafeInteger(saved.epoch) && /^[A-Za-z0-9_-]{43}$/.test(saved.token))
          return {epoch:saved.epoch,token:saved.token};
      } catch {}
      return null;
    }
    let claiming=null;
    async function acquire(takeover=false){
      if(!data?.character)throw fault("character_required");
      if(claiming){
        if(!takeover)return claiming;
        await claiming.catch(()=>{});
      }
      const id=data.character.id;
      const flight=(async()=>{
        const current=takeover?await api(`/v1/characters/${id}`):null;
        const resume=restoreGrant&&data.online.sync?.autonomousHunt===true?savedGrant(id):null;
        const payload=current?.control?{expectedEpoch:current.control.epoch}:resume?{resume}:{};
        const lease=await api(`/v1/characters/${id}/control`,payload);
        if(data?.character?.id!==id)throw fault("session_changed");
        control=lease;
        if(data.online.sync?.autonomousHunt===true)try {
          storage.setItem(resumeKey,JSON.stringify({id,epoch:lease.epoch,token:lease.token}));
        } catch {}
        scheduleRecovery();notify();return control;
      })().finally(()=>{if(claiming===flight)claiming=null;});
      claiming=flight;return flight;
    }
    function realtimeIntentRoom(intent,online=data?.online,id=data?.character?.id){
      const battle=online?.battle;
      const action=intent.action;
      const transient=['world.move','world.stop','battle.target','battle.skill','battle.auto','fruit.cast','fruit.transform','fruit.move','haki.toggle','haki.cast'].includes(action)
        ||action==='duel.execute'&&intent.payload.op==='attack';
      if(!transient||id!==intent.characterId||!(battle?.hp>0)||battle.respawn>0)return null;
      const duel=online.duel?.arena,valley=online.godValley;
      if(battle.duelInstanceId&&duel?.phase==='active'&&duel.selfId===id&&duel.id===battle.duelInstanceId)
        return {kind:'duel',id:duel.id};
      if(battle.godValleyInstanceId&&valley?.event?.status==='active'&&online.world?.mapId==='good-valley'
        &&valley.arena?.id===battle.godValleyInstanceId)return {kind:'valley',id:valley.arena.id};
      return null;
    }
    function acceptRealtimeReceipt(intent,receipt){
      const online=data?.online,room=realtimeIntentRoom(intent);
      if(!room||receipt?.requestId!==intent.requestId||receipt.action!==intent.action)return false;
      if(room.kind==='duel'?receipt.duel?.matchId!==room.id:receipt.godValley?.eventId!==room.id)return false;
      if(receipt.realtime?.mode!==(room.kind==='duel'?'duel':'god-valley')||receipt.realtime?.roomId!==room.id)return false;
      try{validate({character:data.character},{state:receipt.state});}catch{return false;}
      if(receipt.state.version!==intent.expectedVersion+1||receipt.state.version<online.state.version)return false;
      // The authenticated receipt supplies the version for the next input. A
      // lightweight frame reconciles movement/combat independently; inventory and
      // other complete-state commands keep their existing synchronous refresh.
      readVersion++;
      data={...data,online:{...online,state:receipt.state}};
      available=true;
      return true;
    }
    function reconcileCommand(intent){
      const flight=read(!intent.action.startsWith('profile.change-')).finally(()=>{
        if(commandReadFlight===flight)commandReadFlight=null;
      });
      commandReadFlight=flight;return flight;
    }
    // Retry only a definitive rejection. Never resubmit an ambiguous timeout
    // under a new version, or substitute different items / a different reset.
    function retryKey({action,payload},o){
      if(['attributes.allocate','attributes.build','attributes.distribute'].includes(action))return JSON.stringify(o.attributes);
      if(action==='dailyLogin.claim')return JSON.stringify([o.dailyLogin?.dayKey,o.dailyLogin?.claimedDays]);
      if(action==='contract.claim')return JSON.stringify([o.contracts?.daily?.endsAt,o.contracts?.weekly?.endsAt]);
      if(['achievement.claim','referral.claim','prison.claim','dungeon.claim'].includes(action))
        return JSON.stringify([o.dungeons,o.prison?.currentFloor,o.achievements?.claimed]);
      if(action==='forge.execute'&&o.originalInventory){
        const op=payload.operation,inv=o.originalInventory;
        const ids=new Set([op.itemId,op.targetItemId,op.medalItemId,op.successItemId,op.protectionItemId,op.pearlItemId,...(op.itemIds||[])].filter(Boolean));
        if(!ids.size||op.type.startsWith('repair'))return;
        const selected=[...inv.inventory,...Object.values(inv.equipment)].filter(i=>i&&ids.has(i.id));
        if(selected.length===ids.size)return JSON.stringify([inv.forgeSeq,selected.map(({durability,...i})=>i)]);
      }
    }
    async function send(intent,{recovering=false}={}){
      if(busy||intent!==pending||!available||!control||data?.character?.id!==intent.characterId)return;
      busy=true;
      notify();
      let refreshCombat=false;
      try{
        const lease=control;
        let receipt;
        const guard=!recovering?retryKey(intent,data.online):undefined;
        const post=()=>api(`/v1/characters/${intent.characterId}/commands`,{
            requestId:intent.requestId,expectedVersion:intent.expectedVersion,
            action:intent.action,payload:intent.payload,control:{epoch:lease.epoch,token:lease.token},
          });
        try{
          try{receipt=await post();}
          catch(conflict){
            if(conflict.status!==409||conflict.code!=='state_version_conflict'||guard===undefined)throw conflict;
            await reconcileCommand(intent);
            if(intent!==pending||!available||control!==lease||data?.character?.id!==intent.characterId||
               data.online.state.version<=intent.expectedVersion||retryKey(intent,data.online)!==guard)throw conflict;
            const updated={...intent,expectedVersion:data.online.state.version};
            storage.setItem(key,JSON.stringify(updated));
            intent.expectedVersion=updated.expectedVersion;
            receipt=await post();
          }
        }catch(error){
          if(intent!==pending)return;
          if(error.code==="control_conflict"&&control===lease)control=null;
          const transport=!error.status||(error.status>=500&&(error.status!==503||["service_unavailable","unavailable"].includes(error.code)));
          const retry=transport||error.status===408||error.code==="csrf_rejected"||
            (recovering&&["control_conflict","command_rate_limited"].includes(error.code));
          if(!retry){
            await reconcileCommand(intent).catch(()=>{});
            if(intent===pending){
              if(recovering&&!completion)recoveredError=error;
              finishIntent(undefined,error);
            }
          }else if(transport){
            available=false;
          }
          return;
        }
        if(intent!==pending)return;
        // The write receipt is definitive even if refreshing the snapshot fails.
        // Coliseu can fetch its immutable replay immediately. Keep busy until
        // reconciliation completes so no write uses the previous state version.
        const matchId=(receipt?.coliseu||receipt?.result?.coliseu)?.matchId;
        if(intent.action==='coliseu.execute'&&intent.payload.op==='challenge'&&
            typeof matchId==='string'&&/^[a-f0-9-]{36}$/.test(matchId))finishIntent(receipt);
        // Combat input is ready at the write receipt, not after another full
        // profile/inventory read. Reject old reads before releasing the next input.
        refreshCombat=acceptRealtimeReceipt(intent,receipt);
        if(!refreshCombat)await reconcileCommand(intent).catch(()=>{});
        if(intent===pending)finishIntent(receipt);
        return receipt;
      }finally{
        busy=false;
        scheduleRecovery();
        notify();
        if(refreshCombat)void readFrame().catch(()=>{});
      }
    }
    let recoveringFlight=null;
    async function recoverPending(){
      if(recoveringFlight)return recoveringFlight;
      if(!pending||busy)return;
      const intent=pending;
      const flight=(async()=>{
        try{
          if(!available)await read(true);
          if(intent!==pending)return;
          if(!control)await acquire();
          return await send(intent,{recovering:true});
        }finally{
          scheduleRecovery();
        }
      })().finally(()=>{if(recoveringFlight===flight)recoveringFlight=null;});
      recoveringFlight=flight;return flight;
    }
    return {
      enabled: true,
      get network() {
        if(!networkSample)return {rttMs:null,headersMs:null,bodyMs:null,serverMs:null,simulationAgeMs:null,ageMs:null,intervalMs:null};
        const {at,...sample}=networkSample;
        return {...sample,ageMs:Math.max(0,monotonic()-at)};
      },
      get portChatAvailable() { return Boolean(chatEntry); },
      get available() {
        return available;
      },
      get data() {
        return data;
      },
      get controlled() {
        return !!control;
      },
      get busy() {
        return busy;
      },
      get pending() {
        return pending;
      },
      takeRecoveryError(){const error=recoveredError;recoveredError=null;return error;},
      subscribe(fn) {
        listeners.add(fn);
        return () => listeners.delete(fn);
      },
      api,
      read,
      load: read,
      readFrame,
      async createCharacter(payload){await api("/v1/characters",payload);await read();},
      acquire,
      async command(action, payload = {}) {
        if (!validIntent(action, payload)) throw fault("invalid_intent");
        if (pending || busy) throw fault("pending_command");
        if (!available || !control || !data?.character)
          throw fault("control_required");
        const intent = {
          characterId:data.character.id,
          requestId: uuid(),
          expectedVersion: data.online.state.version,
          action,
          payload: JSON.parse(JSON.stringify(payload)),
        };
        if(action!=='message.send')storage.setItem(key, JSON.stringify(intent));
        pending = intent;
        const result=new Promise((resolve,reject)=>{completion={resolve,reject};});
        void send(intent);
        return result;
      },
      renew(background) {
        if (renewing) return renewing;
        if ((!available && background!==true) || !data?.character) return Promise.resolve();
        const presence=typeof background==='boolean'&&data.online.sync?.backgroundPresence===true
          ? {background}:{};
        if(background===true&&!control)return Promise.resolve();
        renewing = (async () => {
          const current = control;
          if (!current) return acquire();
          try {
            const characterId=data.character.id;
            const reply=await api(`/v1/characters/${characterId}/control/renew`, {
              epoch: current.epoch, token: current.token, ...presence,
            });
            if(control===current&&data?.character.id===characterId&&reply.dailyLogin&&
                reply.dailyLogin.serverNow>=(data.online.dailyLogin?.serverNow??0)){
              data={...data,online:{...data.online,dailyLogin:reply.dailyLogin}};
              notify();
            }
          } catch (error) {
            if (control !== current || error.code !== "control_conflict") throw error;
            control = null;
            notify();
            // No expectedEpoch: the server may grant only a free/expired lease.
            // A live controller on another tab/device must never be displaced.
            if(background!==true)return acquire();
          }
        })().finally(() => { renewing = null; });
        return renewing;
      },
      async logout() {
        await api("/v1/auth/logout", { scope: "local" });
        try { storage.removeItem(resumeKey); } catch {}
        readVersion++;
        control = null;
        data = null;
        networkSample = null;
        discard();
        notify();
      },
    };
  }
  root.MareGameSessionFactory = { createSession, validIntent, mergePartyMotion };
  if (typeof module !== "undefined")
    module.exports = { createSession, validIntent, mergePartyMotion };
  if (typeof document !== "undefined") {
    root.MareGameSession = createSession({
      fetch: root.fetch.bind(root),
      storage: root.sessionStorage,
      restoreGrant: document.wasDiscarded===true || root.performance.getEntriesByType("navigation")[0]?.type==="reload",
    });
    document.body.classList.add("online-game", "online-session-loading");
  }
})(globalThis);
