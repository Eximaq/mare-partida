'use strict';
// node tools/berry-hunt.cjs 300 | node tools/berry-simulation.cjs
const fs=require('node:fs'),assert=require('node:assert/strict');
const C=require('../berry-costs.js'),E=require('../berry-economy.js'),F=require('../forge-system.js');
const H=require('../world-battle.cjs').hunt,T=require('../talent-system.js');
const price=require('../inventory-batch.js').price;
const sum=xs=>xs.reduce((a,b)=>a+b,0);
const fmt=(x,d=0)=>x.toLocaleString('pt-BR',{maximumFractionDigits:d});
const tab=(heading,columns,rows)=>{
 console.log('\n## '+heading+'\n');
 console.log('| '+columns.join(' | ')+' |');
 console.log('| --- |'+columns.slice(1).map(()=>' ---: |').join(''));
 for(const row of rows)console.log('| '+row.join(' | ')+' |');
};
function profile(samples){
 const {level,area}=samples[0],seconds=sum(samples.map(r=>r.seconds)),rate=3600/seconds;
 assert.deepEqual(samples.map(s=>s.seed),[1234,77,920]);assert.equal(seconds,900);
 const rolls=samples.flatMap(s=>s.raw).map(([lv,base])=>{
  const mod=E.monsterBase(base,lv,level),bonus=Math.round(mod*1.08),cap=E.killCap(lv);
  return {lv,base,mod,bonus,cap,old:Math.min(300,Math.round(base*1.08)),eligible:Math.min(bonus,cap)};
 });
 const total=field=>sum(samples.map(s=>s[field]))*rate;
 const income=field=>sum(rolls.map(r=>r[field]))*rate;
 const pots=total('life')+total('mana'),ops=pots*C.potionPrice+total('repair');
 const gross=income('eligible'),kph=total('kills');
 assert.equal(rolls.length*rate,kph);
 const sale=price({level:F.lootLevel(level,H.get(area)),plus:0});
 return {area,level,kph,rolls,ops,gross,sale,pots,repair:total('repair'),deaths:total('deaths')/rate,
  old:income('old'),oldOps:pots*100+total('oldRepair'),oldRepair:total('oldRepair'),
  net:gross-ops,mean:key=>fmt(income(key)/kph,1)};
}

// Legal sequential path validated by the game's actual graph, including PT gates.
function schedule(){
 const steps=[],draft=T.empty();
 function step(pt,cost){
  const spent=T.spent(draft);
  assert.equal(spent,(steps.at(-1)?.spent||0)+pt);
  assert(!T.validate('sword',draft,spent));
  steps.push({spent,cost});
 }
 for(let tier=1;tier<=5;tier++){
  for(let r=1;r<=10;r++){
   draft.nodes['sword-0-'+(tier-1)]=r;
   step(1,C.talentRank(tier,r));
  }
  if(tier===1){draft.keystone='wear';step(1,C.talentSpecial('intermediate'));}
 }
 draft.ultimate='asura';step(3,C.talentSpecial('ultimate'));
 return steps;
}
function simulate({name,opening,concentration=false,savers=0,extras=false},maps,rich){
 const steps=schedule(),people=[],sample=[],snapshots=[];
 let stock=opening,minted=0,operations=0,attributes=0,talents=0,secondary=0;
 // Hours per day, active fraction, already trained attributes and already purchased talent steps.
 const mix=concentration?[[200,2,1,.4,0,0],[200,40,1,.7,110,2],[200,95,4,.85,330,12],[1400,180,6,1,690,31]]:
  [[600,2,1,.4,0,0],[700,40,1,.7,110,2],[450,95,4,.85,330,12],[250,180,6,1,690,31]];
 for(const [count,l,hours,duty,spent,next] of mix)for(let i=0;i<count;i++){
  people.push({level:l,hours,duty,spent,next,start:i%24,save:i<count*savers,
   balance:0,kills:0,earned:0,carry:0,expense:0,sales:0});
 }
 assert.equal(people.length,2000);
 for(let hour=0;hour<720;hour++){
  const day=Math.floor(hour/24)+1;
  sample.push(stock);if(sample.length>24)sample.shift();
  const factor=E.factor(sum(sample)/sample.length);
  for(const p of people){
   const session=(hour+24-p.start)%24;
   if(session>=p.hours)continue;
   // Fixed cohorts except for novices. Switch only after paying for the preceding stage.
   if(p.level===2&&day>=2&&p.spent>=5)p.level=5;
   if(p.level===5&&day>=5&&p.spent>=20)p.level=18;
   if(p.level===18&&day>=14&&p.spent>=85)p.level=40;
   const m=p.level===180?rich:maps.get(p.level);
   const kills=Math.floor(m.kph*p.duty);
   let raw=0;
   for(let n=0;n<kills;n++)raw+=m.rolls[(p.kills+n)%m.rolls.length].eligible;
   let npc=0;
   if(extras){
    p.sales+=kills*F.generationRules.normalGearChance;
    npc=Math.floor(p.sales)*m.sale;
    p.sales-=Math.floor(p.sales);
    if(day%7===0&&session===0)npc+=13000;
   }
   p.kills+=kills;
   // Same linear policy after per-spawn caps. Carry all sources in the same wallet.
   const receipt=E.issue(raw+npc,factor,p.carry);
   p.carry=receipt.remainder;p.balance+=receipt.amount;p.earned+=receipt.amount;
   minted+=receipt.amount;stock+=receipt.amount;secondary+=npc*factor;
   p.expense+=m.ops*kills/m.kph;
   const upkeep=Math.floor(p.expense);
   assert(p.balance>=upkeep);
   p.expense-=upkeep;p.balance-=upkeep;operations+=upkeep;stock-=upkeep;
   if(p.save)continue;
   const points=(p.level-1)*5;
   // Only redeemed milestones, plus the specified existing endgame budget.
   const pt=p.level===180?54:p.level===95?26:
    (p.level>=5)+(p.level>=10)+2*(p.level>=20)+(p.kills>=100)+(p.kills>=500)+
    2*(p.kills>=2000)+3*(p.kills>=10000)+(p.earned>=10000)+(p.earned>=100000)+2*(p.earned>=1000000);
   while(p.next<steps.length&&steps[p.next].spent<=pt&&steps[p.next].cost<=p.balance){
    const cost=steps[p.next++].cost;
    p.balance-=cost;stock-=cost;talents+=cost;
   }
   const batch=C.affordableAttributes(p.spent,points-p.spent,p.balance);
   p.spent+=batch.count;p.balance-=batch.cost;stock-=batch.cost;attributes+=batch.cost;
   assert(p.balance>=0);
  }
  assert.equal(stock,opening+sum(people.map(p=>p.balance)));
  assert.equal(stock,opening+minted-operations-attributes-talents);
  if(hour%24===23&&[1,7,30].includes(day)){
   snapshots.push([name,day,fmt(factor,4),...[minted,secondary,operations,attributes,talents,operations+attributes+talents,stock].map(v=>fmt(v))]);
  }
 }
 return snapshots;
}
function report(samples){
 const groups=Object.values(Object.groupBy(samples,s=>s.area+'-'+s.level)).map(profile);
 assert.equal(groups.length,16);
 const progression=groups.slice(0,10),maps=new Map(progression.map(p=>[p.level,p]));
 const farm=groups.filter(m=>m.level===180);
 const rich=farm.reduce((a,b)=>a.net>b.net?a:b);
 const costs=Array.from({length:10},(_,i)=>i+1);
 const input=maps.get(2);
 console.log('# Simulação reproduzível de Berry\n\n[Hipóteses, regras e leitura das tabelas](BERRY-ECONOMY.md). BR por hora de combate contínuo. Cada perfil reúne três amostras de cinco minutos.');
 tab('Combate medido e operações por hora',['Nível','Mapa','Abates/h','Mortes em 15 min','Poções/h','Reparo anterior/h','Reparo/h','Base sorteada¹','Base ajustada¹','Com bônus¹','Elegível¹','Bruto anterior','Líquido anterior','Bruto','Líquido','Operação %'],
 groups.map(m=>[m.level,m.area,m.kph,m.deaths,m.pots,fmt(m.oldRepair),fmt(m.repair),...['base','mod','bonus','eligible'].map(m.mean),fmt(m.old),fmt(m.old-m.oldOps),fmt(m.gross),fmt(m.net),fmt(100*m.ops/m.gross,1)]));
 console.log('\n¹ Médias por abate. Bônus pirata de 8%, fator 1, sem venda de saque. Melhor líquido observado no nível 180 em **'+rich.area+'**.');
 const scenarios=[[150,200,225,250],[150,250,275,300],[150,250,300,350],[150,250,350,500]];
 const index=lv=>lv<30?0:lv<70?1:lv<120?2:3;
 tab('Comparação de tetos por nível do alvo, com a mesma base ajustada',['Até 29 / 30–69 / 70–119 / 120+','Cortes em abates compatíveis','Bruto N2','Bruto N63','Bruto N110','Bruto N180','N180 com Navegador +25%'],
 scenarios.map(c=>{
  const gross=(n,mul=1)=>fmt(4*sum(maps.get(n).rolls.map(r=>Math.min(c[index(r.lv)],Math.round(r.mod*1.08*mul)))));
  const kills=progression.flatMap(m=>m.rolls),clipped=kills.filter(r=>r.bonus>c[index(r.lv)]).length;
  return [c.join(' / '),clipped+' de '+kills.length,...[2,63,110,180].map(n=>gross(n)),gross(180,1.25)];
 }));
 tab('Preço do atributo, com acumulado desde o primeiro',['Ponto','Anterior','Anterior acumulado','Atual','Atual acumulado','Lote até os próximos 5, incluindo este'],
 [1,5,10,25,50,100,250,500,895,1000].map(n=>{
  const old=i=>Math.ceil(100*1.15**Math.floor((i-1)/50))*10;
  return [n,...[old(n),sum(Array.from({length:n},(_,i)=>old(i+1))),C.attributeRange(n-1,1),C.attributeRange(0,n),C.attributeRange(n-1,5)].map(x=>fmt(x))];
 }));
 tab('Talentos comuns, custo unitário por rank',['Tier',...costs,'Soma'],[1,2,3,4,5].map(t=>{
  const fees=costs.map(r=>C.talentRank(t,r));return [t,...[...fees,sum(fees)].map(v=>fmt(v))];
 }));
 const goals=[C.attributeRange(0,1),C.attributeRange(0,5),C.talentRank(1,1),C.attributeRange(0,5)+C.talentRank(1,1)];
 tab('Primeira sessão em Dawn, minutos com saldo inicial zero',['Perfil','Fator','Tempo em combate','Bruto/h','Operação/h','Líquido/h','Operação %','1 ponto','5 pontos','T1 R1','5 pontos + T1 R1'],
 [input,maps.get(5)].flatMap(m=>[.4,1].flatMap(d=>[1,.5,.25,.1].map(f=>{
  const gross=m.gross*f*d,net=gross-m.ops*d;
  return [m.level,fmt(f,2),fmt(d*100)+'%',fmt(gross),fmt(m.ops*d),fmt(net),fmt(100*m.ops*d/gross,1),...goals.map(v=>fmt(60*v/net,2))];
 }))));
 tab('Renda por hora e esforço por melhoria, em horas líquidas',['Nível','Fator','Bruto','Líquido','Operação %','Ponto','BR','h','5 últimos pontos em h','Talento','BR','h'],
 progression.flatMap(m=>[1,.5,.25,.1].map(f=>{
  const n=(m.level-1)*5,gross=m.gross*f,net=gross-m.ops;
  const [tier,rank]=m.level<=8?[1,1]:m.level<=18?[1,4]:m.level<=40?[2,3]:m.level<=63?[3,3]:m.level<=110?[4,4]:[5,m.level===180?8:5];
  const cost=C.attributeRange(n-1,1),talent=C.talentRank(tier,rank);
  return [m.level,fmt(f,2),fmt(gross),fmt(net),fmt(100*m.ops/gross,1),n,fmt(cost),fmt(cost/net,3),fmt(C.attributeRange(n-5,5)/net,3),'T'+tier+' R'+rank,fmt(talent),fmt(talent/net,2)];
 })));
 tab('População de 2.000 ativos, acumulados em BR',['Cenário','Dia','Fator final','Emissão','Dos quais extras¹','Operação','Atributos','Talentos','Destruição total','Estoque final'],
 [{name:'Base',opening:0},{name:'Concentração',opening:0,concentration:true},{name:'Estoque alto',opening:1000000000},{name:'50% poupam',opening:0,savers:.5},{name:'Vendas e caixas',opening:0,extras:true}].flatMap(s=>simulate(s,maps,rich)));
 console.log('\n¹ Estimativa após multiplicador, antes do transporte de frações. Já incluída na emissão. O estoque é reconciliado com os saldos nas 720 horas de cada cenário.');
}
if(require.main===module)report(fs.readFileSync(0,'utf8').trim().split(/\r?\n/).map(line=>JSON.parse(line)));
