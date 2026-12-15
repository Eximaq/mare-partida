const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path');
(async()=>{
 const b=await chromium.launch({headless:true,executablePath:process.env.BENCH_CHROME});
 try{
 for(const width of [1366,390,320]){
  const page=await b.newPage({viewport:{width,height:width>700?790:815},reducedMotion:'reduce'});
  page.setDefaultTimeout(2500);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('https://fixture.invalid/',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><html lang="pt-BR"><meta charset=utf-8><body style="background:#144557"><button id="openStaff">Central</button></body></html>'}));
  await page.goto('https://fixture.invalid/');
  for(const ext of ['css','js']){
    const file=path.resolve(__dirname,'../../staff-panel.'+ext);
    if(ext==='css')await page.addStyleTag({path:file});else await page.addScriptTag({path:file});
  }
  await page.evaluate(()=>{
    const players=['Lótus','Capitão Caju','Estrela Boreal','Farol','Navegante','Orion','Sabiá','Tamanduá','Vento Norte'].map((name,i)=>({name,id:'id'+i,level:78+i*28,status:i===3?'banned':i%3?'online':'offline',rank:i===4?'DEV':null}));
    const items=['Poção de Vida','Botas de Navegante','Pérola do Oceano','Fruta de Neve','Fragmento ancestral','Casaco de Alabasta'].map((name,id)=>({name,id,group:['consumable','equipment','equipment','fruit','material','equipment'][id],rarity:['common','epic','rare'][id%3],sendable:id!==3}));
    window.requests=[];
    const client=window.fixture={available:true,data:{online:{profile:{titles:{staffRole:'DEV'}}}},subscribe(f){this.update=f},
      async api(path,v){
       requests.push([path,v]);
       if(path.endsWith('action'))return {applied:true};
       if(path.endsWith('lookup'))return {player:{...players.find(p=>p.id===v.target),haki:'locked',stock:{potions:42,mana:21,materials:530,warehouse:[],equipment:[{...items[1],id:'worn',def:1,plus:4,level:45}]},inventory:[{...items[1],id:'protected',def:1,quantity:1,protected:true},{...items[0],def:0,id:'singular',quantity:5}]},viewer:'DEV',actions:['give_item','remove_item','grant_vip','ban','set_level'],assignableRanks:[],catalog:items.filter(s=>s.sendable)};
       if(v.report)return {total:1,qualified:1,paid:1,buyers:1,cents:'9000',page:0,rows:[{id:'id0',name:'Lótus',level:51,inviter:'Farol',inviterId:'id3',qualified:'2026-12-14',orders:1,product:'topup',order:'745f3e01',units:100,status:'paid',cents:'9000',moment:'2026-12-15T14:23:22Z'}]};
       const viewer=client.data.online.profile.titles.staffRole;
       return {players,next:null,viewer,overview:{total:945,online:86,restricted:2,reports:viewer==='DEV',items:viewer==='MOD'?[]:items}};
      }};
    MareStaffPanel.mount(client,openStaff,()=>{});
  });
  const loc=s=>page.locator(s),click=s=>loc(s).first().click();
  const check=async(tag)=>{
    await page.waitForFunction(()=>!!document.querySelector('dialog[open]'));
    const overflow=await page.evaluate(()=>{const d=document.querySelector('dialog');return [d.scrollWidth-d.clientWidth, ...Array.from(d.querySelectorAll('[data-hub-view],.hub-main,.staff-profile,.hub-cards,.hub-roster')).map(x=>x.scrollWidth-x.clientWidth)]});
    assert(Math.max(...overflow)<4,tag+' '+width+' '+overflow);
    if(width!==320)await page.screenshot({path:path.join(process.env.QA,tag+width+'.png')});
  };
  await click('#openStaff');await loc('[data-staff-player]').first().waitFor();await check('hub');
  await click('[data-staff-player="id0"]');await click('[data-hub="items"]');await check('items');
  await loc('[data-item-filter]').selectOption('equipment');assert.equal(await loc('[data-pick]').count(),3);
  await click('[data-pick="1"]');await loc('[data-action] input[name=reason]').fill('Teste de entrega');
  await click('[data-action] [type=submit]');await click('[data-confirm]');
  const actions=await page.evaluate(()=>requests.filter(([p])=>p.endsWith('action')));
  assert.equal(actions.length,1);assert.equal(actions[0][1].item,1);assert.equal(actions[0][1].target,'id0');
  await click('[data-hub="items"]');await click('[data-stock="inventory"]');await loc('[data-item-filter]').selectOption('all');
  assert.equal(await loc('[data-pick="protected"]:enabled').count(),0);
  await click('[data-stock="equipment"]');assert.equal(await loc('[data-pick]:enabled').count(),0);
  await click('[data-hub="invites"]');await loc('[data-profile="id3"]').first().waitFor();await check('invites');
  await click('[data-hub="payments"]');await loc('[data-profile="id0"]').first().waitFor();await check('payments');
  await click('[data-profile="id0"]');await loc('[data-name]').waitFor();
  await click('[data-hub="events"]');await loc('[data-open-boss]').waitFor();
  await page.keyboard.press('Escape');await click('#openStaff');await loc('[data-staff-player]').first().waitFor();
  await page.evaluate(()=>{fixture.data.online.profile.titles.staffRole='MOD';fixture.update()});
  await loc('dialog').waitFor({state:'hidden'});await click('#openStaff');await loc('[data-staff-player]').first().waitFor();
  assert.equal(await loc('[data-hub="payments"]:visible,[data-hub="items"]:visible,[data-hub="events"]:visible').count(),0);
  assert.deepEqual(errors,[]);console.log('OK browser',width);
  await page.close();
 }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
