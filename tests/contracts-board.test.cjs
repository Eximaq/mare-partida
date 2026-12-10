const test=require('node:test'),assert=require('node:assert/strict');require('../ui-system.js');const B=require('../contracts-board.js');
const quests=[{id:'crab',title:'Cascos de magma',desc:'Derrote 6 carapaças ígneas.',target:6,gold:85,xp:65},{id:'bandit',title:'Chamas',desc:'Derrote corsários',target:5,gold:125,xp:100},{id:'boss',title:'Chefe',desc:'Chefe de ilha',target:1,gold:280,xp:190}];
test('Permanent contracts remain in Jornada and cannot inflate a daily total',()=>{assert.equal(B.snapshot({quests,period:'daily'}).total,0);assert.equal(B.snapshot({quests,period:'journey'}).total,3);assert.equal(B.periodConfig.journey.recurrence,'once');assert.equal(B.periodConfig.weekly.ids.length,2);});
test('Progress counts completed contracts, not enemy totals, with received and ready distinct',()=>{const data={quests,period:"journey",progress:q=>({crab:3,bandit:5,boss:1}[q.id]),claimed:['boss']};const before=JSON.stringify(data);const v=B.snapshot(data);assert.deepEqual([v.completed,v.total,v.ratio],[2,3,2/3]);assert.deepEqual(v.rows.map(q=>q.status),['ongoing','ready','claimed']);assert.equal(v.rows[0].ratio,.5);assert.equal(JSON.stringify(data),before);assert.match(B.render(data),/data-claim="bandit"/);assert.doesNotMatch(B.render(data),/data-claim="boss"/)});
test('Empty periods never become completed and do not share Daily progress',()=>{for(const period of ['weekly','monthly']){const v=B.snapshot({quests,period,progress:()=>999,claimed:['crab','boss']});assert.deepEqual([v.total,v.completed,v.ratio,v.complete],[0,0,0,false]);assert.doesNotMatch(B.render({quests,period}),/data-claim=/)}});
test('Repeated ids are counted once and progress stays bounded without writing to inputs',()=>{const v=B.snapshot({period:"journey",quests:[...quests,quests[0]],progress:()=>1000,claimed:['boss','boss']});assert.equal(v.total,3);assert.equal(v.completed,3);assert.equal(v.complete,true);assert(v.rows.every(q=>q.ratio===1));const n=B.snapshot({quests,period:"journey",progress:()=>-5});assert(n.rows.every(q=>q.current===0));});
test('Markup escapes catalog text and omits nonexistent final rewards',()=>{const html=B.render({period:"journey",quests:[{...quests[0],title:'<script>alert(1)</script>'}],progress:()=>6});assert(html.includes('&lt;script&gt;'));assert(!html.includes('<script>'));assert.doesNotMatch(html,/A DEFINIR/);assert.match(html,/class="contracts-final"[^>]*><\/div>/);assert(!html.includes('data-claim-final'));});

test('Incomplete recurring rewards do not notify even when one daily or weekly objective is complete',()=>{
  require('../contract-system.js');
  for(const period of ['daily','weekly']){
    const objectives=[{id:period+'-combat',title:'Monstros derrotados',target:2,current:2},{id:period+'-berry',title:'Berry coletado',target:8,current:3}];
    const data={period,quests:objectives,progress:q=>q.current,[period]:{claimed:false,objectives}};
    const html=B.render(data),tab=key=>html.match(new RegExp('<button[^>]*data-contract-period="'+key+'"[^>]*>[\\s\\S]*?<\\/button>'))[0];
    const card=id=>html.match(new RegExp('<article[^>]*data-contract-id="'+id+'"[\\s\\S]*?<\\/article>'))[0];
    assert.doesNotMatch(tab(period),/class="reward-pending-dot"/,'the tab only notifies rewards the player can collect');
    assert.match(card(period+'-combat'),/data-state="ready"/);
    assert.match(card(period+'-combat'),/>Concluído<\/span>/);
    assert.doesNotMatch(card(period+'-combat'),/class="reward-pending-dot"/);
    assert.doesNotMatch(card(period+'-berry'),/class="reward-pending-dot"/);
    assert.doesNotMatch(tab(period==='daily'?'weekly':'daily'),/class="reward-pending-dot"/);
    assert.deepEqual(B.claimable(data),[],'a completion marker must not unlock the cycle reward');
    assert.match(html,/data-contract-claim-all[^>]*disabled/);
    assert.deepEqual(B.notificationIds(data),[]);
    assert.deepEqual(B.notificationIds({...data,[period]:{...data[period],claimed:true}}),[]);
    assert.deepEqual(B.notificationIds({...data,progress:()=>0}),[],'a fresh cycle must not inherit the old notification');
  }
});

test('Contract notification markers exclude claimed and locked missions and retain available final rewards',()=>{
  const missions=[{id:'daily-mission-ready',title:'Pronta',target:1,current:1},{id:'daily-mission-claimed',title:'Recebida',target:1,current:1,claimed:true},{id:'daily-mission-locked',title:'Bloqueada',target:1,current:1,gated:true}];
  const data={quests:missions,progress:q=>q.current,weekly:{claimed:false,objectives:[{id:'weekly-combat',target:3,current:3}]}};
  assert.deepEqual(B.notificationIds(data),['daily-mission-ready','weekly-reward']);
  assert.deepEqual(B.notificationIds(data,'daily'),['daily-mission-ready']);
  assert.deepEqual(B.notificationIds(data,'monthly'),[]);
  assert.deepEqual(B.notificationIds(data,'professional'),[]);
});

test('Claim all includes ready contracts in other tabs and each complete cycle only once',()=>{
  require('../contract-system.js');
  const mission={id:'weekly-mission-impel',title:'Impel Down',target:1,current:1,claimed:false};
  const daily={claimed:false,objectives:[{id:'daily-combat',target:2,current:2},{id:'daily-berry',target:8,current:8}]};
  const weekly={claimed:false,objectives:[{id:'weekly-combat',target:3,current:2}]};
  const data={quests:[...quests,quests[1],mission,...daily.objectives,...weekly.objectives],period:'monthly',progress:q=>q.current??({crab:3,bandit:5,boss:1}[q.id]),claimed:['boss'],daily,weekly};
  assert.equal(typeof B.claimable,'function','the board exposes the confirmed rewards available across periods');
  assert.deepEqual(B.claimable(data),['weekly-mission-impel','bandit','daily-reward']);
  const html=B.render(data);
  assert.match(html,/<button[^>]*data-contract-claim-all[^>]*>Resgatar tudo \(3\)<\/button>/);
  assert.match(html,/<button[^>]*data-contract-period="weekly"[^>]*>[\s\S]*?class="reward-pending-dot"/);
  const journey=B.render({...data,period:'journey'}),card=id=>journey.match(new RegExp('<article[^>]*data-contract-id="'+id+'"[\\s\\S]*?<\\/article>'))[0];
  assert.match(card('bandit'),/class="reward-pending-dot"/);
  assert.doesNotMatch(card('boss'),/class="reward-pending-dot"/);
  assert.doesNotMatch(card('crab'),/class="reward-pending-dot"/);
  assert.deepEqual(B.claimable({...data,claimed:['boss','bandit'],daily:{...daily,claimed:true},quests:data.quests.map(q=>q===mission?{...q,claimed:true}:q)}),[]);
  assert.deepEqual(B.claimable({quests:[{...mission,gated:true}],progress:()=>1}),[]);
  assert.deepEqual(B.claimable({daily:{claimed:false,objectives:[]}}),[]);
  assert.match(B.render({quests,progress:()=>0}),/data-contract-claim-all[^>]*disabled/);
  assert.match(B.render({...data,blocked:true}),/data-contract-claim-all[^>]*disabled/);
});

test('Claim all waits for confirmed state, prevents a second batch, and skips rewards already received',async()=>{
  assert.equal(typeof B.claimAll,'function','claim all is a guarded serial operation');
  const data={quests,progress:()=>10,claimed:[]};let release;
  const started=[];
  const first=B.claimAll({getData:()=>data,claim:async id=>{
    started.push(id);
    if(id==='crab')await new Promise(resolve=>{release=resolve;});
    data.claimed.push(id);
    if(id==='crab')data.claimed.push('boss');
    return true;
  }});
  assert.equal(B.claiming,true);assert.deepEqual(started,['crab']);
  const duplicate=await B.claimAll({getData:()=>data,claim:()=>assert.fail('a second batch must not claim')});
  assert.equal(duplicate.busy,true);release();
  assert.deepEqual((await first).claimed,['crab','bandit']);
  assert.deepEqual(started,['crab','bandit']);assert.equal(B.claiming,false);
  assert.deepEqual((await B.claimAll({getData:()=>data,claim:()=>assert.fail('nothing is pending')})).claimed,[]);
});

test('A partial failure leaves the rest pending and a retry cannot pay confirmed rewards again',async()=>{
  assert.equal(typeof B.claimAll,'function');
  const data={quests,progress:()=>10,claimed:[]};
  const first=await B.claimAll({getData:()=>data,claim:async id=>{if(id==='bandit')return false;data.claimed.push(id);return true;}});
  assert.deepEqual(first.claimed,['crab']);assert.equal(first.failed,'bandit');assert.equal(B.claiming,false);
  const retry=await B.claimAll({getData:()=>data,claim:async id=>{data.claimed.push(id);return true;}});
  assert.deepEqual(retry.claimed,['bandit','boss']);assert.deepEqual(data.claimed,['crab','bandit','boss']);
  const unconfirmed=await B.claimAll({getData:()=>({quests,progress:()=>10,claimed:[]}),claim:async()=>true});
  assert.deepEqual(unconfirmed.claimed,[]);assert.equal(unconfirmed.failed,'crab');
});


test('Weekly notification clears after confirmed claims and does not survive a new cycle',()=>{
  const data={period:'weekly',quests:[{id:'weekly-mission-upgrade',title:'Aprimorar',target:7,current:7,claimed:false}],progress:q=>q.current,
    weekly:{cycle:30,claimed:false,objectives:[{id:'weekly-combat',target:2,current:2},{id:'weekly-berry',target:8,current:3}]}};
  data.quests.push(...data.weekly.objectives);
  assert.deepEqual(B.notificationIds(data,'weekly'),['weekly-mission-upgrade']);
  data.quests[0].claimed=true;
  assert.deepEqual(B.notificationIds(data,'weekly'),[]);
  data.weekly.objectives[1].current=8;
  assert.deepEqual(B.notificationIds(data,'weekly'),['weekly-reward']);
  data.weekly.claimed=true;
  assert.deepEqual(B.notificationIds(data,'weekly'),[]);
  const fresh=JSON.parse(JSON.stringify(data));fresh.weekly.cycle++;fresh.weekly.claimed=false;
  for(const q of [...fresh.quests,...fresh.weekly.objectives]){q.current=0;q.claimed=false;}
  assert.deepEqual(B.notificationIds({...fresh,progress:q=>q.current},'weekly'),[]);
});
