'use strict';
const titles=['Guardião das Vilas','Herdeiro da Cerejeira','Comandante do Inverno'];
const looks=['Ramos de pinho','Sakura','Gelo azul','Inverno'];
const scenes=['Enfermaria do cais','Porto da Neve Rosa','Fortaleza Boreal'];
const slots={head:200,legs:500,boots:500,coat:1000,gloves:1000};
const garments=[['Cachecol','Calça','Botas','Casaco','Luvas'],['Tricórnio','Calça','Botas','Sobretudo','Luvas'],['Quepe','Calça','Botas','Manto','Luvas']];
const collections=['Primeira Neve','Neve Rosa','Geada'];
function plan(cut){
 const users=new Map(),issues=[],rights=[],totals={},payments=new Set(),sources=new Set();
 const get=id=>{if(!id)throw Error('Conta sem identificação');if(!users.has(id))users.set(id,{peak:0,paid:0,used:0,keys:new Set(),orders:[]});return users.get(id)};
 function add(id,code,kind,label,evidence,qty=1){
   const u=get(id);
   if(u.keys.has(code))return;
   if(!Number.isSafeInteger(qty)||qty<1||!evidence)throw Error('Direito inválido');
   u.keys.add(code);rights.push({account_id:id,code,kind,label,qty,evidence});
   totals[code]=(totals[code]||0)+qty;
 }
 function hold(id,reason){issues.push({account_id:id,reason})}
 for(const p of cut.people){
   const id=p.account,u=get(id);
   u.peak=Math.max(u.peak,p.peak||0);
   const grant=(...args)=>add(id,...args);
   if(p.beta||p.moved)grant('beta','badge','Beta Player','participação registrada');
   if(p.lost)grant('beta-seculo-perdido','title','Membro do Século Perdido','título ou carta original');
   if(p.gold)grant('beta-golden-age','title','Membro da Era de Ouro','título ou doação');
   if(p.coby)grant('coby','skin','Coby · Visual completo','aquisição registrada');
   if(p.hat)grant('straw-hat-v3','cosmetic','Chapéu de Palha do Luffy','coleção original');
   const bits=p.bits||0;
   for(let i=0;i<3;i++){
     const origin=i?'Drum · conjunto '+i:'Drum · pétalas';
     if(i&&!(bits&(1<<(i-1))))continue;
     for(const [j,[k,n]] of Object.entries(slots).entries())
       if(i||p.earned>=n)grant('drum-'+i+'-'+k,'cosmetic',garments[i][j]+' · '+collections[i],origin);
     if(i||p.earned>=1400){
       grant('drum-title-'+i,'title',titles[i],origin);
       grant('winter-'+i,'frame',looks[i],origin);
       grant('snow-'+i,'banner',scenes[i],origin);
     }
   }
   if(p.earned>=1400)grant('drum','badge','Natal de Drum','1.400 pétalas');
   if(bits&32)grant('winter-3','frame','Inverno','Loja de Drum');
   if(bits&8)grant('flakes','emote','Flocos de neve','Loja de Drum');
   for(const offer of p.receipts||[])if(!(bits&(1<<offer)))hold(id,'Recibo de Drum sem compra consolidada');
 }
 for(const t of cut.payments){
   if(!t.paid||t.cancelled)continue;
   const u=get(t.account);
   if(!t.proof||!t.receipt||!Number.isSafeInteger(t.amount)||t.amount<=0||t.disputed){hold(t.account,'Pagamento sem conciliação');continue}
   if(payments.has(t.receipt)||sources.has(t.proof)){hold(t.account,'Comprovante repetido');continue}
   payments.add(t.receipt);sources.add(t.proof);u.paid+=t.amount;
 }
 for(const o of cut.orders){
   if(!o.delivered||o.revoked)continue;
   const u=get(o.account);
   if(!o.receipt||!o.confirmed||!o.complete||payments.has(o.receipt)||u.orders.length){hold(o.account,'Pacote pendente ou repetido');continue}
   payments.add(o.receipt);u.orders.push(o.receipt);
   if(o.units!=null){
     if(!Number.isSafeInteger(o.units)||o.units<=0||!Number.isSafeInteger(o.prior)){hold(o.account,'Custo não comprovado');continue}
     if(o.prior<o.units)hold(o.account,'Pacote com moeda de origem mista');
     u.used+=o.units;
   }
   add(o.account,'luffy','skin','Pacote Luffy',o.receipt);
   add(o.account,'beta-golden-age','title','Membro da Era de Ouro',o.receipt);
 }
 for(const [id,u] of users){
   if(u.peak>=50)add(id,'beta-seculo-perdido','title','Membro do Século Perdido','nível 50+');
   if(u.peak>=100)add(id,'straw-hat-v3','cosmetic','Chapéu de Palha do Luffy','nível 100+');
   if(u.used>u.paid)hold(id,'Pacote acima das recargas');
   else if(u.paid>u.used)add(id,'paid','credit','Kairoseki de recarga','recargas confirmadas menos pacote',u.paid-u.used);
 }
 for(const [key,total] of Object.entries(cut.blockers||{}))if(total)hold(null,key+' ('+total+')');
 return {summary:{topups:cut.payments.filter(p=>p.paid&&!p.cancelled).length,
   gross:[...users.values()].reduce((s,u)=>s+u.paid,0),usedInPack:[...users.values()].reduce((s,u)=>s+u.used,0),
   vipRestoredSeparately:0,accounts:users.size,characters:cut.people.filter(p=>p.hero).length,crews:cut.crews,
   peak100:[...users.values()].filter(u=>u.peak>=100).length,recipients:[...users.values()].filter(u=>u.keys.size).length,
   rights:rights.length,totals,holds:issues.length,byKind:Object.fromEntries([...new Set(rights.map(r=>r.kind))].map(k=>[k,rights.filter(r=>r.kind===k).length]))},rights,issues};
}
module.exports={plan,slots,collections,garments,titles,looks,scenes};
if(require.main===module){
 const cut=JSON.parse(require('fs').readFileSync(0,'utf8'));
 const result=plan(cut);
 console.log(JSON.stringify(process.argv.includes('--private')?result:result.summary,null,2));
}
