'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

// Exercises the real UMD renderers and navigation controller with a minimal DOM
// host. Asset decoding and browser layout are verified by separate checks.

async function verifyCrewIconRendering(sources) {
  const results = [];
  const check = (name, action) => {try {action(); results.push({name,ok:true});} catch (error) {results.push({name,ok:false,error:error.message});}};
  const assert = (value, message) => {if(!value)throw new Error(message);};
  const expectedProfessions = [
    ['doctor','Médico','infirmary','profession-doctor.webp'],
    ['command','Oficial de Comando','command','profession-command.webp'],
    ['cook','Cozinheiro','galley','profession-cook.webp'],
    ['carpenter','Carpinteiro','workshop','profession-carpenter.webp'],
    ['navigator','Navegador','navigation','profession-navigator.webp']
  ];
  const dir='assets/ui/icon-refresh-20261205/';
  const scope = {};
  const document = {activeElement:null,visibilityState:'visible'};
  new Function('globalThis','document','setInterval','clearInterval','module','require',sources.flag+'\n'+sources.ui)(scope,document,()=>0,()=>{},undefined,undefined);
  const ui=scope.MareCrewUI;
  const choices=expectedProfessions.map(([id,name,facility])=>({id,name,facility,benefit:'Benefício profissional',benefitEffect:'benefício',material:{id:'surgery-manual-pages',name:'Páginas do Manual de Cirurgia',icon:'assets/ui/crew/professional-surgery-manual-pages.webp'}}));
  const objectives=[
    {id:'hunt',title:'Caçada',description:'Derrote monstros.',xp:250},
    {id:'boss',title:'Chefe',description:'Derrote o chefe.',xp:200},
    {id:'war',title:'Guerra dos Reinos',description:'Participe da guerra.',xp:200},
    {id:'collection',title:'O Manual Perdido',description:'Colete páginas.',xp:400}
  ].map(row=>({...row,progress:0,target:1,status:'active',available:true}));
  const profession={profession:'doctor',choices,level:1,experience:0,levelStartXp:0,nextLevelXp:400,week:{startAt:'2026-12-01T00:00:00Z',endAt:'2026-12-08T00:00:00Z',earnedXp:0,limit:1000,objectives},history:[]};
  const glyphs=html=>Array.from(html.matchAll(/<img\b(?=[^>]*\bclass="[^"]*\bcrew-glyph\b[^"]*")(?=[^>]*\bsrc="([^"]+)")[^>]*>/g),m=>m[1]);
  const objectSource=(html,key,attribute)=>{
    const expression=new RegExp('<button\\b[^>]*'+attribute+'="'+key+'"[^>]*>([\\s\\S]*?)<\\/button>');
    return expression.exec(html)?.[1].match(/<img\b[^>]*\bsrc="([^"]+)"/)?.[1];
  };
  for(const [id,,facility,file] of expectedProfessions){
    check('profile uses distinct art: '+id,()=>{
      const html=ui.contracts({...profession,profession:id});
      assert(glyphs(html).includes(dir+file),'Missing rendered profession art for '+id);
      assert(html.includes('assets/ui/crew/portraits/'+id+'.webp'),'Existing portrait missing for '+id);
    });
  }
  check('profession selection uses five distinct images',()=>{
    const html=ui.contracts({...profession,profession:null},{selection:'carpenter'});
    const sources=new Set(glyphs(html));
    assert(sources.size===5,'Expected five unique profession images, found '+sources.size);
    for(const [,,,file] of expectedProfessions)assert(sources.has(dir+file),'Selection missing '+file);
  });
  check('legacy commander resolves to command art',()=>{
    assert(glyphs(ui.contracts({...profession,profession:'commander'})).includes(dir+'profession-command.webp'),'Legacy commander alias lost');
  });
  check('professional boss, war and hunt have distinct art',()=>{
    const html=ui.contracts(profession),actual=['hunt','boss','war'].map(id=>objectSource(html,id,'data-professional-contract'));
    const expected=[dir+'objective-hunt.webp',dir+'objective-boss.webp',dir+'objective-war.webp'];
    assert(actual.every((path,index)=>path===expected[index]),'Unexpected objective art: '+JSON.stringify(actual));
    assert(new Set(actual).size===3,'Boss, war and hunt cannot share one image');
    assert(objectSource(html,'collection','data-professional-contract')==='assets/ui/crew/professional-surgery-manual-pages.webp','Existing material icon was changed');
  });
  const missions=[['kills','Caçada'],['bosses','Chefes'],['kingdom-war','Guerra dos Reinos']].map(([type,title])=>({id:type,type,title,description:title,progress:0,target:1,xp:100,coins:10,endsAt:'2026-12-08T00:00:00Z',completedAt:null}));
  const group={id:'crew-fixture',name:'Tripulação dos Ícones',tag:'ICON',role:'member',level:1,xp:0,levelStartXp:0,nextLevelXp:100,capacity:12,memberCount:5,treasury:1000,flag:'0'.repeat(1024),shipAppearance:'classic',policy:'open',minLevel:1,facilities:{hull:1,infirmary:1,galley:1,command:1,workshop:1,navigation:1,warehouse:1},benefits:{doctor:0,command:0,cook:0,carpenter:0,navigator:0},projects:[],missions,members:expectedProfessions.map(([id,name])=>({id,name,role:'member',classId:'sword',factionId:'pirate',level:20,online:false,power:10,contribution:0,profession:{id,level:1},actions:{}}))};
  const dto={crew:{group,coins:{balance:0,price:100,claims:[]},invitations:[],applications:[],listing:[],contribution:0,donation:{used:0,limit:1000,resetsAt:'2026-12-08T00:00:00Z'}},profession};
  const initialDto=JSON.stringify(dto),events={},commands=[],errors=[];
  const frame={scrollTop:0,querySelector:()=>null,contains:()=>false};
  const body={innerHTML:'',contains:()=>false,querySelector:selector=>selector==='.crew-window'?frame:null,querySelectorAll:()=>[],addEventListener:(type,handler)=>{events[type]=handler;}};
  const controller=ui.create({body,read:async()=>dto,command:(...args)=>{commands.push(args);throw new Error('Unexpected gameplay command');},available:()=>true,canWrite:()=>false,selfId:()=> 'doctor',onError:error=>errors.push(error.message)});
  const click=dataset=>{const node={dataset,disabled:false,focus(){}};events.click({target:{closest:()=>node}});};
  controller.open();await controller.refresh();
  check('initial crew overview renders all profession benefits',()=>{
    assert(errors.length===0,'Controller render error: '+errors.join('; '));
    for(const [,,,file] of expectedProfessions)assert(glyphs(body.innerHTML).includes(dir+file),'Overview missing '+file);
  });
  click({crewView:'members'});
  check('crew roster uses all five profession images',()=>{
    for(const [,,,file] of expectedProfessions)assert(glyphs(body.innerHTML).includes(dir+file),'Roster missing '+file);
  });
  click({crewView:'missions'});
  check('collective missions use matching distinct objective art',()=>{
    const actual=['kills','bosses','kingdom-war'].map(id=>objectSource(body.innerHTML,id,'data-crew-mission'));
    assert(JSON.stringify(actual)===JSON.stringify([dir+'objective-hunt.webp',dir+'objective-boss.webp',dir+'objective-war.webp']),'Unexpected collective mission art: '+JSON.stringify(actual));
  });
  click({crewView:'ship'});
  check('seven ship facilities use images separate from professions',()=>{
    const expected=['hull','infirmary','galley','command','workshop','navigation','warehouse'];
    const actual=expected.map(id=>objectSource(body.innerHTML,id,'data-crew-facility'));
    for(let i=0;i<expected.length;i++)assert(actual[i]===dir+'facility-'+expected[i]+'.webp','Facility '+expected[i]+' missing its own image');
    assert(new Set(actual).size===7,'Facility images repeat');
  });
  for(const id of ['hull','infirmary','galley','command','workshop','navigation','warehouse']){
    click({crewFacility:id});
    check('selected facility detail uses own art: '+id,()=>{
      const heading=body.innerHTML.match(/<section class="crew-card crew-ship-detail"><h3>([\s\S]*?)<\/h3>/)?.[1]||'';
      assert(glyphs(heading).includes(dir+'facility-'+id+'.webp'),'Detail missing facility art for '+id);
    });
  }
  controller.close();
  check('rendering does not alter progression or send commands',()=>{
    assert(commands.length===0,'Presentation sent gameplay commands');
    assert(JSON.stringify(dto)===initialDto,'Rendering mutated server data');
  });
  return {cases:results.length,passed:results.filter(row=>row.ok).length,failed:results.filter(row=>!row.ok),results};
}

test('crew icon consumers render distinct art without changing gameplay data', async () => {
  const result = await verifyCrewIconRendering({
    flag: fs.readFileSync(path.join(__dirname, '../crew-flag.js'), 'utf8'),
    ui: fs.readFileSync(path.join(__dirname, '../crew-ui.js'), 'utf8')
  });
  assert.deepEqual(result.failed, []);
  assert.equal(result.cases, 20);
  assert.equal(result.passed, 20);
});
