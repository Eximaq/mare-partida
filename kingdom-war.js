(function(root,factory){
  if(typeof module==='object'&&module.exports)module.exports=factory();
  else root.MareKingdomWar=factory();
})(globalThis,function(){
  'use strict';
  const TZ='America/Sao_Paulo', DAY=86400000;
  const rules=Object.freeze({preparation:15*60000,attackWindow:30*60000,extension:4*60000,team:12,territoryLimit:3,participationCoins:1,
    travel:5000,garrison:90000,support:30000,disconnect:30000,loading:20000,countdown:0,fight:120000,arena:'kingdom-war-bastion'});
  const islands=Object.freeze([
    ['dawn','Ilha Dawn','Berry por hora','berry',1000,'dawn'],
    ['shells','Cidade das Conchas','Defesa','defense',0.05,'shells'],
    ['orange','Orange Town','XP por hora','xp',500,'orange'],
    ['syrup','Vila Syrup','Vida máxima','hp',0.05,'syrup'],
    ['rare-animals','Ilha dos Animais Raros','Multiplicador de drop','drop',0.05,'rare-animals'],
    ['conomi','Ilhas Conomi — Arlong Park','Ataque','attack',0.05,'arlong'],
    ['kumate','Ilha Kumate','Energia máxima','energy',0.05,'kumate'],
    ['sixis','Ilha Sixis','XP de combate','combatXp',0.05,'sixis'],
    ['loguetown','Loguetown','Dano de habilidades','skillDamage',0.15,'loguetown'],
  ].map(([id,name,label,benefit,value,art])=>Object.freeze({id,name,label,benefit,value,art})));
  const formatter=new Intl.DateTimeFormat('en-CA',{timeZone:TZ,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
  const local=ms=>Object.fromEntries(formatter.formatToParts(ms).filter(p=>p.type!=='literal').map(p=>[p.type,+p.value]));
  const utc=x=>Date.UTC(x.year,x.month-1,x.day,x.hour||0,x.minute||0,x.second||0);
  function saturday(day){
    const date=new Date(day),base={year:date.getUTCFullYear(),month:date.getUTCMonth()+1,day:date.getUTCDate(),hour:14};
    const wall=utc(base);
    let start=wall;
    for(let i=0;i<3;i++)start+=wall-utc(local(start));
    return {id:date.toISOString().slice(0,10),prepare:start-rules.preparation,start,cutoff:start+rules.attackWindow,finish:start+rules.attackWindow+rules.extension};
  }
  function calendar(now){
    const {year,month,day:date}=local(now);
    const day=utc({year,month,day:date});
    const saturdayDay=day-((new Date(day).getUTCDay()+1)%7)*DAY;
    const thisWeek=saturday(saturdayDay), active=now>=thisWeek.prepare?thisWeek:saturday(saturdayDay-7*DAY);
    const next=saturday(Date.parse(active.id)+7*DAY);
    return {...active,expires:next.finish,nextPrepare:next.prepare};
  }
  function create(times){
    return {times,phase:'prepare',sequence:0,crews:{},players:{},offers:{},support:{},notes:[],battleResults:[],
      islands:Object.fromEntries(islands.map(({id})=>[id,{id,owner:null,confirmed:null,window:null,queue:[],battle:null,controlSince:null,frozen:false}]))};
  }
  const reject=(code)=>{throw Object.assign(new Error(code),{code});};
  const member=(war,id)=>war.players[id];
  const crew=(war,id)=>war.crews[id];
  const participationActions=new Set(['damage','support','objective','defense']);
  function participate(war,id,action){
    const p=member(war,id);
    if(!p||p.withdrawn||!participationActions.has(action))return;
    const evidence=(p.participation??=[]);
    if(!evidence.includes(action))evidence.push(action);
  }
  const rewardRecipients=war=>Object.values(war.players).filter(p=>p.participation?.length).map(p=>p.id);
  const names=(war,ids)=>ids.map(id=>member(war,id)).filter(Boolean);
  const matches=(p,state,id)=>p?.state===state&&p.at===id;
  const own=(war,ids,id)=>ids.some(pid=>member(war,pid)?.crew===id);
  const allied=(war,a,b)=>!!b&&(a===b||crew(war,a)?.ally===b&&crew(war,b)?.ally===a);
  // Receipts are emitted only by authoritative transitions. Persisting them and
  // the war state happens in one database transaction in the server adapter.
  const eloState=war=>war.elo??=(
    {version:1,events:[],seen:{},guardMs:{},guardAt:null,guards:[]}
  );
  function eloEvent(war,crewId,kind,sourceId,at,opponentId){
    if(!crew(war,crewId)?.valid)return;
    const elo=eloState(war),key=[crewId,kind,sourceId].join(':');
    if(elo.seen[key])return;
    elo.seen[key]=true;
    elo.events.push({crewId,kind,sourceId,editionId:war.times.id,at,...(opponentId?{opponentId}:{})});
  }
  function accrueGarrisonElo(war,now,people){
    const elo=eloState(war),from=elo.guardAt,to=Math.min(now,war.times.cutoff);
    if(from===null||to<=from||to-from>rules.disconnect)return;
    const untilByCrew={};
    for(const guard of elo.guards){
      const current=people[guard.id];
      if(!current||current.crew!==guard.crewId||current.joined!==crew(war,guard.crewId)?.eligible[guard.id])continue;
      const until=Math.min(to,guard.until,current.online?to:current.onlineUntil??from);
      untilByCrew[guard.crewId]=Math.max(untilByCrew[guard.crewId]??from,until);
    }
    for(const [crewId,until]of Object.entries(untilByCrew)){
      const before=elo.guardMs[crewId]??0;
      elo.guardMs[crewId]=Math.min(180000,before+Math.max(0,until-from));
      if(elo.guardMs[crewId]>=180000)eloEvent(war,crewId,'participation',war.times.id,from+Math.max(0,180000-before));
    }
  }
  function sampleGarrisonElo(war,now,people){
    const elo=eloState(war);
    elo.guardAt=Math.min(now,war.times.cutoff);elo.guards=[];
    if(war.phase!=='open'||now>=war.times.cutoff)return;
    for(const t of Object.values(war.islands)){
      if(!t.owner||t.confirmed!==t.owner||t.battle||!hasOwn(war,t))continue;
      for(const p of defenders(war,t,true)){
        const current=people[p.id];
        if(!current?.online||!allied(war,p.crew,t.owner))continue;
        elo.guards.push({id:p.id,crewId:p.crew,until:Math.min(current.onlineUntil??now+rules.disconnect,now+rules.disconnect)});
      }
    }
  }
  const note=(war,island,reason,now,extra={})=>{
    war.notes.push({island:island.id,reason,now,...extra});
    if(war.notes.length>100)war.notes.shift();
  };
  function assign(p,state,at=null,until=null){Object.assign(p,{state,at,until});}
  function voyage(p,from,to,now,kind){p.journey={from,to,startedAt:now,arrivesAt:now+rules.travel,kind};}
  function release(war,ids,now){
    for(const p of names(war,ids)){
      if(p.withdrawn){assign(p,'withdrawn');continue;}
      // A reservation has not sailed yet. Cancelling it must not invent a
      // return from an island or leave the character waiting at the port.
      if(!war.islands[p.at]){assign(p,'available');delete p.journey;continue;}
      voyage(p,p.at,'port',now,'return');
      assign(p,'returning',null,now+rules.travel);
    }
  }
  function defenders(war,t,online=false){
    return Object.values(war.players).filter(p=>matches(p,'garrison',t.id)&&!p.withdrawn&&(!online||p.offline===null));
  }
  const hasOwn=(war,t)=>defenders(war,t,true).some(p=>p.crew===t.owner);
  function hold(war,t,now){
    if(t.confirmed===t.owner&&t.controlSince!==null)return;
    closeControl(war,t,now);
    t.confirmed=t.owner;t.controlSince=now;
    eloEvent(war,t.owner,'conquest',t.id,now);
  }
  function closeControl(war,t,now){
    if(t.confirmed&&t.controlSince!==null){
      const elapsed=Math.max(0,Math.min(war.times.cutoff,now)-Math.max(war.times.start,t.controlSince));
      crew(war,t.confirmed).controlMs+=elapsed;
    }
    t.controlSince=null;
  }
  function dropGarrison(war,t,now){
    release(war,Object.values(war.players).filter(p=>p.at===t.id&&['garrison','travel'].includes(p.state)).map(p=>p.id),now);
  }
  function windowFor(war,t,now,reason){t.window={reason,until:Math.min(now+rules.garrison,war.times.finish)};}
  function resolveWindow(war,t,now){
    if(hasOwn(war,t)){for(const p of defenders(war,t,true))participate(war,p.id,'defense');hold(war,t,now);note(war,t,'confirmed',now,{crew:t.owner});}
    else{
      closeControl(war,t,now);dropGarrison(war,t,now);t.owner=null;t.confirmed=null;
      note(war,t,'neutralized',now);
    }
    t.window=null;
  }
  function snapshot(war,now,people){
    for(const c of Object.values(war.crews)){
      const current=Object.values(people).filter(p=>p.crew===c.id&&!(Date.parse(p.joined)>war.times.start));
      c.eligible=Object.fromEntries(current.map(p=>[p.id,p.joined]));
      c.valid=current.some(p=>p.id===c.leader&&p.online&&p.leader===p.id&&p.faction===c.faction);
      const selected=c.selected??current.filter(p=>member(war,p.id)?.present).slice(0,rules.team).map(p=>p.id);
      c.roster=c.valid?selected.filter(id=>current.some(p=>id===p.id&&p.online&&p.available&&member(war,id)?.present)):[];
      for(const p of current){
        const prior=member(war,p.id);
        if(prior&&!c.roster.includes(p.id))delete war.players[p.id];
      }
    }
    for(const p of Object.values(war.players))if(!crew(war,p.crew)?.roster.includes(p.id))delete war.players[p.id];
    for(const c of Object.values(war.crews)){
      if(!c.valid||!crew(war,c.ally)?.valid)c.ally=null;
    }
    war.offers={};war.phase='open';
  }
  function finishBattle(war,t,now,outcome){
    const b=t.battle;
    if(b.phase==='fighting'&&['attack','defend'].includes(outcome)&&b.attackers.length&&b.defenders.length){
      const participants=names(war,b.attackers.concat(b.defenders));
      for(const id of new Set(participants.map(p=>p.crew)))eloEvent(war,id,'participation',war.times.id,now);
      const winner=outcome==='attack'?b.crew:b.owner,loser=outcome==='attack'?b.owner:b.crew;
      const survivors=(outcome==='attack'?b.attackers:b.defenders).some(id=>b.actors[id]?.hp>0);
      if(survivors)eloEvent(war,winner,'victory',b.id,now,loser);
    }
    const alive=b.defenders.filter(id=>b.actors[id]?.hp>0&&!member(war,id)?.withdrawn&&(member(war,id)?.offline===null||now-member(war,id).offline<rules.disconnect));
    if(outcome==='attack'){
      release(war,b.attackers.concat(b.defenders),now);dropGarrison(war,t,now);closeControl(war,t,now);
      t.owner=b.crew;t.confirmed=null;windowFor(war,t,now,'capture');
    }else if(outcome==='defend'){
      release(war,b.attackers.concat(b.defenders.filter(id=>!alive.includes(id))),now);
      for(const p of names(war,alive))assign(p,'garrison',t.id);
      windowFor(war,t,now,'reorganize');
    }else{
      release(war,b.attackers,now);
      for(const p of names(war,b.defenders)){
        if(p.withdrawn||p.offline!==null&&now-p.offline>=rules.disconnect)release(war,[p.id],now);
        else assign(p,'garrison',t.id);
      }
      t.owner=t.confirmed;
    }
    war.battleResults.push({id:b.id,island:t.id,attackingCrew:b.crew,defendingCrew:b.owner,outcome,at:now});
    note(war,t,outcome,now,{battle:b.id,crew:b.crew});t.battle=null;
    if(outcome==='technical'&&war.phase==='open'&&t.owner&&!hasOwn(war,t))windowFor(war,t,now,'abandonment');
  }
  function battleStartTime(war,b,now,connected=id=>member(war,id)?.offline===null){
    if(!b||b.phase!=='loading')return null;
    const earliest=Number.isFinite(b.startsAt)?b.startsAt:b.until;
    if(now<earliest)return null;
    const ids=b.attackers.concat(b.defenders);
    const allReady=ids.every(id=>b.ready[id]&&connected(id)&&!member(war,id)?.withdrawn);
    if(allReady){
      // Older persisted ready flags were booleans. New timestamps prevent a
      // late-ready participant from starting combat in the simulated past.
      const readyAt=Math.max(earliest,...ids.map(id=>typeof b.ready[id]==='number'?b.ready[id]:earliest));
      if(readyAt<=now)return Math.min(readyAt,b.until);
    }
    return now>=b.until?b.until:null;
  }
  function advanceBattle(war,t,now,combat){
    const b=t.battle;
    const begins=battleStartTime(war,b,now);
    if(begins!==null){
      const ready=ids=>ids.filter(id=>b.ready[id]&&member(war,id)?.offline===null&&!member(war,id).withdrawn);
      const attackers=ready(b.attackers), defendersReady=ready(b.defenders);
      if(!attackers.length){finishBattle(war,t,begins,'no-attackers');return;}
      if(!defendersReady.length){for(const id of attackers)participate(war,id,'objective');finishBattle(war,t,begins,'attack');return;}
      release(war,b.attackers.concat(b.defenders).filter(id=>!attackers.includes(id)&&!defendersReady.includes(id)),begins);
      try{
        b.actors=combat.create(attackers,defendersReady,begins,b.arena);b.preview=null;
        if(Object.keys(b.actors).length!==attackers.length+defendersReady.length)throw Error('Incomplete arena');
      }catch(error){combat.onError?.(error,b.id);finishBattle(war,t,begins,'technical');return;}
      b.attackers=attackers;b.defenders=defendersReady;b.phase='countdown';b.until=begins+rules.countdown;
      for(const p of names(war,attackers.concat(defendersReady)))assign(p,'fighting',t.id);
    }
    if(b.phase==='countdown'&&now>=b.until){b.phase='fighting';b.tick=b.until;b.until+=rules.fight;}
    if(b.phase!=='fighting')return;
    const end=Math.min(now,b.until);
    try{
      combat.step(b,end,id=>{
        const offline=member(war,id)?.offline;
        return offline===null||offline===undefined?Infinity:offline+rules.disconnect;
      });
    }catch(error){combat.onError?.(error,b.id);finishBattle(war,t,end,'technical');return;}
    for(const [id,actions] of Object.entries(b.participation??{}))for(const action of actions)participate(war,id,action);
    const alive=ids=>ids.some(id=>b.actors[id]?.hp>0);
    const attack=alive(b.attackers),defense=alive(b.defenders);
    if(!attack||!defense||now>=b.until)finishBattle(war,t,end,attack&&!defense?'attack':'defend');
  }
  function territoryCapacity(war,crewId){
    let held=0,reserved=0;
    for(const t of Object.values(war.islands)){
      if(t.owner===crewId)held++;
      if(t.battle?.crew===crewId)reserved++;
    }
    return {held,reserved};
  }
  function nextOrder(war,t,now,combat){
    while(t.queue.length&&!t.battle&&!t.window){
      const q=t.queue[0];
      const valid=q.members.filter(id=>matches(member(war,id),'reserved',q.id)&&member(war,id).offline===null&&!member(war,id).withdrawn);
      const blocked=allied(war,q.crew,t.owner)||!own(war,valid,q.crew);
      const {held,reserved}=territoryCapacity(war,q.crew);
      if(blocked||held>=rules.territoryLimit){
        t.queue.shift();
        release(war,q.members.filter(id=>matches(member(war,id),'reserved',q.id)),now);
        note(war,t,blocked?'invalid-order':'island-limit',now,{crew:q.crew});continue;
      }
      if(held+reserved>=rules.territoryLimit)return;
      t.queue.shift();
      release(war,q.members.filter(id=>!valid.includes(id)&&matches(member(war,id),'reserved',q.id)),now);
      if(!t.owner){
        t.owner=q.crew;windowFor(war,t,now,'capture');
        for(const p of names(war,valid)){
          assign(p,'travel',t.id,now+rules.travel);voyage(p,'port',t.id,now,'occupy');
        }
        note(war,t,'provisional',now,{crew:q.crew});return;
      }
      const garrison=defenders(war,t).map(p=>p.id);
      try{combat.checkArena(rules.arena);}
      catch(error){combat.onError?.(error,q.id);release(war,valid,now);note(war,t,'technical',now,{crew:q.crew});continue;}
      t.battle={id:q.id,crew:q.crew,owner:t.owner,arena:rules.arena,phase:'loading',startsAt:now+rules.travel,until:now+rules.loading,
        attackers:valid,defenders:garrison,ready:{},actors:{},preview:null};
      for(const p of names(war,valid.concat(garrison)))assign(p,'loading',t.id);
      for(const p of names(war,valid))voyage(p,'port',t.id,now,'attack');
      release(war,Object.values(war.players).filter(p=>matches(p,'travel',t.id)).map(p=>p.id),now);
    }
  }
  function finalize(war){
    const now=war.times.finish,rows=[];
    for(const t of Object.values(war.islands)){
      if(t.battle)finishBattle(war,t,now,'technical');
      if(t.window)resolveWindow(war,t,now);
      closeControl(war,t,war.times.cutoff);t.frozen=true;
    }
    for(const c of Object.values(war.crews).filter(c=>c.valid)){
      rows.push({id:c.id,name:c.name,tag:c.tag,flag:c.flag,faction:c.faction,
        islands:Object.values(war.islands).filter(t=>t.confirmed===c.id).map(t=>t.id),controlMs:c.controlMs});
    }
    for(const row of rows)for(const island of row.islands)eloEvent(war,row.id,'final_control',island,now);
    rows.sort((a,b)=>b.islands.length-a.islands.length||b.controlMs-a.controlMs||a.name.localeCompare(b.name,'pt-BR')||a.id.localeCompare(b.id));
    for(const [i,row]of rows.entries()){
      const prior=rows[i-1];
      row.rank=prior&&row.islands.length===prior.islands.length&&row.controlMs===prior.controlMs?prior.rank:i+1;
    }
    war.ranking=rows;
    for(const p of Object.values(war.players))assign(p,'finished');
    war.phase='finished';
  }
  function advance(war,now,people,combat){
    if(war.phase==='prepare'&&now>=war.times.start)snapshot(war,now,people);
    if(war.phase==='prepare'||war.phase==='finished')return;
    accrueGarrisonElo(war,now,people);
    for(const p of Object.values(war.players)){
      const current=people[p.id];
      if(current?.crew!==p.crew||current?.joined!==crew(war,p.crew).eligible[p.id])p.withdrawn=true;
      if(current?.online)p.offline=null;
      else if(p.offline===null)p.offline=Math.min(now,Math.max(war.times.start,current?.onlineUntil??now));
      if(['loading','fighting'].includes(p.state))continue;
      if(p.withdrawn){assign(p,'withdrawn');continue;}
      if(p.offline!==null&&now-p.offline>=rules.disconnect){assign(p,'disconnected');continue;}
      if(p.state==='disconnected'&&p.offline===null)assign(p,'available');
      if(p.state==='returning'&&p.until<=now)assign(p,'available');
      if(p.state==='travel'&&p.until<=now){
        const t=war.islands[p.at];
        if(t.battle||t.frozen||!allied(war,p.crew,t.owner))release(war,[p.id],now);
        else{
          assign(p,'garrison',t.id);
          if(p.journey?.kind==='occupy')participate(war,p.id,'objective');
        }
      }
    }
    for(const request of Object.values(war.support)){
      if(request.until>now&&now<war.times.cutoff)continue;
      release(war,request.members.filter(id=>matches(member(war,id),'reserved',request.id)),Math.min(now,request.until));
      delete war.support[request.id];
    }
    if(war.phase==='open'&&now>=war.times.cutoff){
      war.phase='closing';
      for(const t of Object.values(war.islands)){
        for(const q of t.queue)release(war,q.members.filter(id=>matches(member(war,id),'reserved',q.id)),war.times.cutoff);
        t.queue=[];
        if(!t.battle&&!t.window)t.frozen=true;
      }
    }
    for(const t of Object.values(war.islands)){
      if(t.frozen)continue;
      if(t.battle&&now<=war.times.finish)advanceBattle(war,t,now,combat);
      if(t.battle)continue;
      if(t.owner&&!t.window&&war.phase==='open'&&!hasOwn(war,t)){
        const lost=defenders(war,t).filter(p=>p.crew===t.owner).map(p=>p.offline).filter(t=>t!==null);
        windowFor(war,t,lost.length?Math.max(...lost):now,'abandonment');
      }
      if(t.window&&(hasOwn(war,t)||now>=t.window.until))resolveWindow(war,t,hasOwn(war,t)?now:t.window.until);
      if(war.phase==='open')nextOrder(war,t,now,combat);
      else if(!t.window&&!t.battle)t.frozen=true;
    }
    if(now>=war.times.finish)finalize(war);
    sampleGarrisonElo(war,now,people);
  }
  function roster(war,ids,crewId,allow=[]){
    if(!ids.length||ids.length>rules.team||new Set(ids).size!==ids.length)reject('war_invalid_members');
    for(const id of ids){
      const p=member(war,id);
      if(!p||p.crew!==crewId||p.withdrawn||p.offline!==null||!(p.state==='available'||allow.includes(id)))reject('war_member_unavailable');
    }
  }
  function order(war,t,crewId,ids,now,id){
    if(territoryCapacity(war,crewId).held>=rules.territoryLimit)reject('war_island_limit');
    if(allied(war,crewId,t.owner)||t.queue.some(q=>q.crew===crewId)||t.battle?.crew===crewId)reject('war_order_forbidden');
    if(!own(war,ids,crewId))reject('war_invalid_members');
    for(const p of names(war,ids)){assign(p,'reserved',id);delete p.journey;}
    t.queue.push({id,crew:crewId,members:ids,confirmedAt:now});
  }
  function garrison(war,t,crewId,ids,now){
    if(t.owner!==crewId||t.battle||t.frozen)reject('war_garrison_locked');
    const installed=Object.values(war.players).filter(p=>p.at===t.id&&['travel','garrison'].includes(p.state));
    if(installed.length+ids.length>rules.team||!own(war,installed.map(p=>p.id).concat(ids),crewId))reject('war_invalid_members');
    for(const p of names(war,ids)){
      assign(p,'travel',t.id,now+rules.travel);voyage(p,'port',t.id,now,'garrison');
    }
  }
  function execute(war,now,person,input){
    const {op,territory,target,members=[],support}=input,c=crew(war,person.crew),t=war.islands[territory],p=member(war,person.id);
    const leader=person.online&&person.leader===person.id&&(!c||c.leader===person.id);
    if(op==='presence'){
      if(war.phase!=='prepare'||!person.online||!person.crew||!person.available)reject('war_presence_forbidden');
      war.players[person.id]={id:person.id,crew:person.crew,present:true,offline:null,state:'available',at:null,until:null};
      return;
    }
    if(op==='ready'){
      if(!p||p.withdrawn||p.offline!==null||p.state!=='loading')reject('war_not_called');
      const b=war.islands[p.at]?.battle;
      if(!b||b.phase!=='loading'||target!==b.id)reject('war_not_called');
      b.ready[p.id]||=now;return;
    }
    if(!leader)reject('war_leader_required');
    if(op==='register'){
      if(war.phase!=='prepare')reject('war_registration_closed');
      if(!c)war.crews[person.crew]={id:person.crew,leader:person.id,name:person.crewName,tag:person.tag,flag:person.flag,faction:person.faction,
        ally:null,selected:null,roster:[],eligible:{},controlMs:0,valid:false};
      return;
    }
    if(!c)reject('war_crew_required');
    if(war.phase==='prepare'){
      if(op==='roster'){roster(war,members,c.id);c.selected=members;return;}
      if(op==='ally-break'){
        if(c.ally)crew(war,c.ally).ally=null;
        c.ally=null;delete war.offers[c.id];
        for(const id of Object.keys(war.offers))if(war.offers[id]===c.id)delete war.offers[id];
        return;
      }
      const other=crew(war,target);
      if(!other||other.id===c.id||other.faction!==c.faction||other.ally||c.ally)reject('war_ally_forbidden');
      if(op==='ally-offer'){war.offers[c.id]=other.id;return;}
      if(op==='ally-accept'&&war.offers[other.id]===c.id){c.ally=other.id;other.ally=c.id;delete war.offers[other.id];delete war.offers[c.id];return;}
      reject('war_ally_forbidden');
    }
    if(!c.valid||!['open','closing'].includes(war.phase))reject('war_order_forbidden');
    if(op==='support-accept'){
      const s=war.support[target],st=war.islands[s?.territory];
      if(!s||crew(war,s.crew)?.ally!==c.id||!st||st.frozen||war.phase!=='open')reject('war_support_forbidden');
      roster(war,members,c.id);
      const ids=s.members.concat(members);
      if(ids.length>rules.team||!s.members.every(id=>matches(member(war,id),'reserved',s.id)&&member(war,id).offline===null))reject('war_invalid_members');
      if(s.kind==='attack')order(war,st,s.crew,ids,now,s.id);
      else garrison(war,st,s.crew,ids,now);
      delete war.support[s.id];return;
    }
    if(!t||t.frozen)reject('war_territory_locked');
    if(op==='confirm'){
      if(t.owner!==c.id||!hasOwn(war,t)||t.battle||(!t.window&&t.confirmed!==c.id))reject('war_garrison_invalid');
      if(t.window)resolveWindow(war,t,now);return;
    }
    if(op==='withdraw'){
      if(t.owner!==c.id||t.battle)reject('war_garrison_locked');
      const ids=members.filter(id=>member(war,id)?.at===t.id&&['travel','garrison'].includes(member(war,id).state));
      if(!ids.length||ids.length!==members.length)reject('war_invalid_members');
      release(war,ids,now);return;
    }
    if(op==='cancel'){
      const i=t.queue.findIndex(q=>q.crew===c.id);
      if(i<0)reject('war_order_locked');
      const [q]=t.queue.splice(i,1);
      release(war,q.members.filter(id=>matches(member(war,id),'reserved',q.id)),now);return;
    }
    if(op==='attack'||op==='garrison'){
      if(op==='attack'&&war.phase!=='open')reject('war_order_forbidden');
      roster(war,members,c.id);
      if(support){
        if(!c.ally||war.phase!=='open'||Object.values(war.support).some(s=>s.crew===c.id&&s.territory===t.id))reject('war_support_forbidden');
        if(op==='attack'&&territoryCapacity(war,c.id).held>=rules.territoryLimit)reject('war_island_limit');
        if(op==='attack'&&(allied(war,c.id,t.owner)||t.queue.some(q=>q.crew===c.id)||t.battle?.crew===c.id))reject('war_order_forbidden');
        if(op==='garrison'&&(t.owner!==c.id||t.battle))reject('war_garrison_locked');
        const id=war.times.id+'-'+(++war.sequence);
        for(const p of names(war,members)){assign(p,'reserved',id);delete p.journey;}
        war.support[id]={id,crew:c.id,territory:t.id,members,kind:op,until:now+rules.support};return;
      }
      if(op==='attack')order(war,t,c.id,members,now,war.times.id+'-'+(++war.sequence));
      else garrison(war,t,c.id,members,now);
      return;
    }
    reject('war_order_forbidden');
  }
  function project(war,now,person,people,combat){
    if(!war)return {now,phase:'waiting',times:calendar(now),territories:islands};
    const c=crew(war,person?.crew),p=member(war,person?.id),t=war.islands[p?.at];
    const crews=Object.values(war.crews).map(({id,name,tag,flag,faction,ally,valid})=>({id,name,tag,flag,faction,ally,valid}));
    const viewPlayer=x=>({id:x.id,name:x.name,level:x.level,classId:x.classId,online:x.online,
      state:member(war,x.id)?.state??'unregistered',present:!!member(war,x.id)?.present,at:member(war,x.id)?.at,until:member(war,x.id)?.until,journey:member(war,x.id)?.journey});
    return {now,phase:war.phase,times:war.times,territories:islands,crews,me:{id:person?.id,crew:person?.crew,
      leader:!!person?.leader&&person.leader===person.id&&(!c||c.leader===person.id),registered:!!c,selected:c?.selected,roster:c?.roster,player:p},participationReward:{eligible:!!p?.participation?.length,delivered:!!p?.participation?.length&&war.participationSettled===true},
      roster:Object.values(people).filter(x=>x.crew&&x.crew===person?.crew).map(viewPlayer),
      offers:Object.entries(war.offers).filter(([,to])=>to===person?.crew).map(([from])=>from),
      support:Object.values(war.support).filter(s=>s.crew===person?.crew||crew(war,s.crew)?.ally===person?.crew),
      voyages:Object.values(war.players).filter(p=>!p.withdrawn&&p.journey&&p.journey.arrivesAt+5000>=now)
        .map(p=>({id:p.id,name:people[p.id]?.name??'Navegante',crew:p.crew,journey:p.journey})),
      islands:Object.values(war.islands).map(i=>({...i,battle:i.battle&&{id:i.battle.id,phase:i.battle.phase,until:i.battle.until,
        startsAt:i.battle.startsAt,crew:i.battle.crew,attackers:i.battle.attackers.length,defenders:i.battle.defenders.length},
        garrison:defenders(war,i).map(p=>({id:p.id,crew:p.crew,online:p.offline===null,name:people[p.id]?.name??'Navegante',
          classId:people[p.id]?.classId,level:people[p.id]?.level,factionId:people[p.id]?.faction})),queue:i.queue.map(q=>({id:q.id,crew:q.crew,count:q.members.length}))})),
      arena:t?.battle&&['loading','fighting'].includes(p.state)?{...combat.view(t.battle),ready:!!t.battle.ready[p.id]}:null,
      ranking:war.ranking,notes:war.notes.slice(-12)};
  }
  return {rules,islands,calendar,create,advance,execute,project,participate,rewardRecipients,battleStartTime};
});
