'use strict';

// Real production components with deterministic transport responses. This page
// does not load an account session, a game save, or any production service.
(() => {
  const tiers=[['bronze','Bronze',0,1000],['prata','Prata',1000,3000],['ouro','Ouro',3000,6000],['platina','Platina',6000,10000],['diamante','Diamante',10000,15000],['mestre','Mestre dos Mares',15000,22000],['lenda','Lenda dos Mares',22000,null]];
  const names=['Marujos da Aurora','Ventos do Norte','Marés do Norte','Guardiões da Última Aurora','Estrela do Horizonte','Navegantes do Amanhecer','Lendas do Oceano'];
  function elo(index,points){
    const [id,name,minPoints,max]=tiers[index],next=tiers[index+1];
    return {id,name,points,minPoints,next:next?{id:next[0],name:next[1],minPoints:next[2]}:null,currentPoints:points-minPoints,pointsToNext:max===null?0:max-points,progress:max===null?100:100*(points-minPoints)/(max-minPoints)};
  }
  const flag=Array.from({length:1024},(_,i)=>{
    const x=i%32,y=Math.floor(i/32);
    return x<3||x>28||y<3||y>28?'0':x>13&&x<18||y>13&&y<18?'e':x>8&&x<23&&y>8&&y<23?'c':'2';
  }).join('');
  const base={id:'crew-fixture',name:'Marés do Norte',tag:'MDN',flag,role:'captain',captainId:'player',captain:'Navegante',level:3,xp:1800,levelStartXp:1500,nextLevelXp:3000,memberCount:8,capacity:12,shipStage:1,power:184250,minLevel:20,policy:'approval',treasury:12000,facilities:{hull:1,infirmary:1,galley:1,command:1,workshop:1,navigation:1,warehouse:1},members:[],projects:[],missions:[{id:'mission-1',type:'kills',title:'Caçada dos Mares',target:120000,progress:27000,xp:800,eloPoints:150,eloAwarded:null,completedAt:null,endsAt:'2026-12-07T00:00:00Z'}],history:[],benefits:{},elo:elo(2,4250)};
  const entries=tiers.map((tier,index)=>({...base,id:'crew-'+index,name:names[index],tag:['MA','VN','MDN','GUA','EH','NA','LO'][index],rank:7-index,elo:elo(index,index===0?450:tier[2]+750)})).reverse();
  const body=document.getElementById('dialogBody'),commands=[];
  let mode='hud',controller;
  function payload(){
    return {crew:{serverNow:'2026-12-03T17:00:00Z',blockedUntil:null,group:mode==='hud'?base:null,listing:mode==='listing'?entries:[],applications:[],invites:[],donation:{used:200,limit:1000,resetsAt:'2026-12-04T17:00:00Z'},contribution:200,coins:null},profession:null};
  }
  async function show(next){
    controller?.close();controller=null;mode=next;
    document.getElementById('dialogTitle').textContent=next==='ranking'?'Hierarquia dos Mares':'Tripulação';
    document.querySelectorAll('[data-preview]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.preview===next)));
    if(next==='ranking'){
      body.innerHTML='<section class="hierarchy-board"><header><h2>Ranking de tripulações</h2></header><div class="crew-hierarchy-ranking">'+MareCrewUI.ranking(entries)+'</div></section>';
      return;
    }
    controller=MareCrewUI.create({body,read:async()=>structuredClone(payload()),command:async(action,data)=>{commands.push({action,payload:data});},confirm(){},selfId:()=> 'player',available:()=>true});
    controller.open();await controller.refresh();
  }
  window.crewEloQA={
    show,commands,
    async bump(){base.elo=elo(2,base.elo.points+50);await controller.refresh();},
    async legend(){base.elo=elo(6,30125);await controller.refresh();},
    async completeMission(){base.missions[0].progress=base.missions[0].target;base.missions[0].completedAt='2026-12-03T17:01:00Z';base.missions[0].eloAwarded=0;await controller.refresh();},
  };
  document.querySelectorAll('[data-preview]').forEach(button=>button.addEventListener('click',()=>void show(button.dataset.preview)));
  void show('hud');
})();
