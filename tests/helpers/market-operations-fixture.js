'use strict';
// Authoritative boundary fixture only. Rendering, selection, pagination,
// confirmations, validation and command construction belong to MareMarketUI.
(() => {
  const copy=value=>JSON.parse(JSON.stringify(value));
  const now='2026-12-10T15:00:00.000Z',expiresAt='2099-12-11T15:00:00.000Z';
  const item=index=>({instanceId:'item-'+index,catalogId:1,name:'Registro '+String(index+1).padStart(2,'0'),slot:'weapon',classId:'sword',category:'weapons',rarity:'epic',level:50,potential:85,upgrade:2,origin:'native',attributes:{attack:52,strength:9},pearls:[],quantity:1,durability:100000});
  const listing=(index,patch={})=>({id:'listing-'+index,item:item(index),seller:{id:'peer',name:'Lia do Farol'},quantity:1,mode:'auction',currency:'berry',status:'active',version:3,feeBps:1000,minOffer:1000,buyNow:9000,directPrice:null,highestOffer:null,createdAt:now,expiresAt,...patch});
  const seed=()=>({
    market:[listing(100,{id:'direct',mode:'direct',directPrice:19000}),listing(101,{id:'auction-kairoseki',currency:'kairoseki',minOffer:7,buyNow:30})],
    inventory:[item(90)],
    offers:Array.from({length:29},(_,i)=>({id:'proposal-'+i,version:4,amount:i===1?17:2800,reserved:i===1?17:2800,status:'pending',createdAt:now,listing:listing(i,i===1?{currency:'kairoseki',minOffer:7,buyNow:30}:{})})),
    sales:Array.from({length:29},(_,i)=>listing(i,{id:'own-'+i,seller:{id:'self',name:'Você'},feeBps:i===0?1500:1000,proposals:i===0?[{id:'received',version:5,amount:10019,status:'pending',buyer:{id:'peer',name:'Lia do Farol'},createdAt:now}]:[],status:i===1||i===2?'sold':'active',currency:i===2?'kairoseki':'berry',sale:i===1?{id:'sale-berry',currency:'berry',gross:20000,fee:2000,net:18000,soldAt:now,collectedAt:null,buyer:{id:'buyer',name:'Comprador'}}:i===2?{id:'sale-kairoseki',currency:'kairoseki',gross:90,fee:9,net:81,soldAt:now,collectedAt:null,buyer:{id:'buyer',name:'Comprador'}}:null})),
    purchases:Array.from({length:29},(_,i)=>({id:'purchase-'+i,listing:listing(i,{status:'sold'}),currency:'berry',gross:19000,soldAt:now,mailId:'mail-'+i,deliveredAt:null})),
    exchange:[{id:'exchange-peer',version:6,offered:'kairoseki',berryPerLot:'750',kairosekiPerLot:'1',lotsRemaining:'20',sellerName:'Faroleiro',own:false}],
    ownOffers:[{id:'exchange-own',version:7,offered:'berry',berryPerLot:'900',kairosekiPerLot:'1',lotsRemaining:'10',sellerName:'Você',own:true}],
    withdrawals:[{amount:'400',requestedAt:now,dueAt:expiresAt,completedAt:null}],
  });
  const db=seed(),reads=[],writes=[],confirmations=[],mail=[];
  const holds=[],waiting=[];
  let available=true,writable=true,legacyCurrencies=false;
  const base=()=>({wallet:{available:'500000',reserved:'5600',receivable:'18000'},...(legacyCurrencies?{}:{kairoseki:{available:'1000',reserved:'17',receivable:'81'},listingCurrencies:true}),feeBps:1000,durations:[24,48,72],exchangeAvailable:true,savingsAvailable:true,bankAvailable:false,pending:0,notices:[]});
  function response(view,params){
    if(view==='badge')return {pending:0};
    if(view==='savings')return {...base(),totals:{wallet:'1000',active:'640.25',pending:'400',total:'1040.25',withdrawable:'640',nextInterestAt:expiresAt},withdrawals:copy(db.withdrawals),entries:[],page:1,hasMore:false};
    let rows=db[view]||[];
    if(view==='purchases'&&params.listingId)rows=rows.filter(r=>r.listing.id===params.listingId);
    if(view==='sales'&&params.status)rows=rows.filter(r=>params.status==='proposals'?r.proposals.some(p=>p.status==='pending'):r.status===params.status);
    if(view==='exchange')rows=rows.filter(r=>r.offered===(params.exchangeMode==='sell'?'berry':'kairoseki'));
    const page=Math.max(1,Number(params.page)||1),start=(page-1)*24;
    return {...base(),entries:copy(rows.slice(start,start+24)),page,hasMore:start+24<rows.length,ownOffers:copy(db.ownOffers),kairosekiAvailable:'1000'};
  }
  function read(view,params={}){
    reads.push({view,params:copy(params)});
    const result=response(view,params),hold=holds.findIndex(x=>x.view===view&&x.page===(params.page||1));
    if(hold>=0){holds.splice(hold,1);return new Promise((resolve,reject)=>waiting.push({resolve,reject,result,view,page:params.page||1}));}
    return Promise.resolve(result);
  }
  const dialog=document.querySelector('#confirm');
  let accept=null;
  function confirm(model,callback){
    confirmations.push(copy(model));accept=callback;
    document.querySelector('#confirmTitle').textContent=model.title;
    document.querySelector('#confirmBody').textContent=[model.message,model.model?.result].filter(Boolean).join('\n');
    dialog.classList.add('confirmation-overlay');dialog.showModal();
  }
  function dismiss(){dialog.close();dialog.classList.remove('confirmation-overlay');accept=null;}
  document.querySelector('#cancelConfirm').addEventListener('click',dismiss);
  document.querySelector('#acceptConfirm').addEventListener('click',async()=>{const callback=accept;dismiss();await callback?.();});
  const controller=MareMarketUI.create({
    body:document.querySelector('#body'),fetch:read,available:()=>available,controlled:()=>writable,selfId:()=> 'self',
    command:async payload=>{writes.push(copy(payload));return {ok:true};},confirm,openMail:id=>mail.push(id),
    icon:()=>'<span aria-hidden="true">◈</span>',className:id=>id,
  });
  window.marketFixture={db,reads,writes,confirmations,mail,controller,
    legacyCurrency:()=>{legacyCurrencies=true;},
    hold:(view,page)=>holds.push({view,page}),waiting:()=>waiting.length,
    release:()=>{for(const entry of waiting.splice(0))entry.resolve(entry.result);},
    reject:()=>{for(const entry of waiting.splice(0))entry.reject({code:'market_unavailable'});},
    setWritable:value=>{writable=value;return controller.refresh();},
    setAvailable:value=>{available=value;return controller.refresh();},
  };
  controller.open();
})();
