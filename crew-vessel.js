(function(root){
  'use strict';

  const ASSET_ROOT='assets/ui/crew/';
  const CAPACITIES=[12,16,20,25,30];
  const labels={hull:'Casco',infirmary:'Enfermaria',galley:'Cozinha',command:'Comando',workshop:'Oficina',navigation:'Navegação',warehouse:'Armazém'};
  const appearances=Object.freeze({classic:{label:'Clássico'},corsair:{label:'Corsário'},naval:{label:'Naval'}});
  const ids=Object.keys(labels);
  const moduleIds=ids.filter(id=>id!=='hull');

  // Coordinates are relative to each original hull canvas, not to the HUD.
  // The flag coordinates retain the game's existing crewArt contract.
  // Sail bounds are native pixels. A final false marks triangular cloth: it
  // carries the crew color while the square emblem remains on the broad sails.
  const hulls=[
    {width:320,height:180,displayHeight:60,flag:[55,6],sailCut:66,paintCut:75,
      sails:[[138,47,66,57],[97,71,35,35,false]],
      anchors:{warehouse:[35,76,11],infirmary:[46,76,11],galley:[56,76,10],workshop:[66,75,11],navigation:[73,67,8],command:[80,66,11]}},
    {width:229,height:160,displayHeight:74,flag:[39.4,2.5],sailCut:70,paintCut:81,
      sails:[[70,24,40,27],[131,20,42,28],[58,65,58,45],[122,61,59,44],[9,45,59,61,false],[178,41,40,56,false]],
      anchors:{warehouse:[28,80,11],infirmary:[41,80,11],galley:[54,80,11],workshop:[66,77,12],navigation:[77,70,8],command:[88,68,13]}},
    {width:253,height:162,displayHeight:70,flag:[37,1],sailCut:68,paintCut:80,
      sails:[[71,18,43,38],[130,4,50,47],[58,64,63,46],[120,57,68,51],[8,35,65,70,false],[183,37,67,62,false]],
      anchors:{warehouse:[28,80,11],infirmary:[41,80,11],galley:[54,80,11],workshop:[66,77,12],navigation:[77,70,8],command:[88,68,13]}},
    {width:268,height:202,displayHeight:84,flag:[35.7,7],sailCut:73,paintCut:83,
      sails:[[78,34,33,24],[138,21,37,25],[188,49,41,36],[75,62,42,33],[130,49,51,40],[72,102,51,40],[123,96,65,47],[12,76,65,66,false],[200,65,63,61,false]],
      anchors:{warehouse:[27,82,11],infirmary:[39,82,11],galley:[51,82,11],workshop:[63,80,12],navigation:[75,74,8],command:[86,72,13]}},
    {width:267,height:214,displayHeight:90,flag:[32.4,9],sailCut:72,paintCut:81,
      sails:[[67,41,34,26],[128,22,41,27],[180,52,43,42],[61,69,48,41],[117,52,57,48],[58,114,54,40],[111,105,71,49],[0,70,64,80,false],[187,72,72,65,false]],
      anchors:{warehouse:[27,81,11],infirmary:[39,81,11],galley:[51,81,11],workshop:[63,79,12],navigation:[75,73,8],command:[86,71,13]}}
  ];

  function level(value){
    const numeric=Number(value);
    return Number.isFinite(numeric)?Math.max(1,Math.min(5,Math.floor(numeric)||1)):1;
  }
  function asset(id,atLevel){
    return id==='hull'?ASSET_ROOT+'hull-'+level(atLevel)+'.png':ASSET_ROOT+'ship/'+id+'-'+level(atLevel)+'.webp';
  }
  const facilities=Object.freeze(Object.fromEntries(ids.map(id=>[id,Object.freeze({
    id,label:labels[id],maxLevel:5,src:atLevel=>asset(id,atLevel)
  })])));

  function escape(value){
    return String(value??'').replace(/[&<>"']/g,character=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[character]));
  }
  function flagSource(value){
    return typeof value==='string'&&/^data:image\/png;base64,[A-Za-z0-9+/]+=*$/.test(value)?value:'';
  }
  function sailColor(value){
    const flags=root.MareCrewFlag||(typeof module==='object'?require('./crew-flag.js'):null);
    if(typeof value!=='string'||!/^[0-9a-f]{1024}$/.test(value))return '#11151c';
    const edge=Array(16).fill(0),all=Array(16).fill(0);
    for(let i=0;i<value.length;i++){
      const ink=parseInt(value[i],16);
      if(!ink)continue;
      all[ink]++;
      if(i<32||i>=992||i%32===0||i%32===31)edge[ink]++;
    }
    const colors=edge.some(Boolean)?edge:all;
    const ink=colors.indexOf(Math.max(...colors));
    return flags?.palette?.[ink]||'#11151c';
  }

  function describe(group,options={}){
    const source=group?.facilities||{};
    const levels=Object.fromEntries(ids.map(id=>[id,level(source[id])]));
    const activeFacility=ids.includes(options.activeFacility)?options.activeFacility:'';
    const isPreview=Boolean(options.preview&&activeFacility&&levels[activeFacility]<5);
    if(isPreview)levels[activeFacility]++;
    const stage=levels.hull;
    const hull=hulls[stage-1];
    const candidate=options.appearance??group?.shipAppearance??'classic';
    const appearance=Object.hasOwn(appearances,candidate)?candidate:'classic';
    return {
      stage,capacity:CAPACITIES[stage-1],levels,appearance,activeFacility,isPreview,
      hullSrc:asset('hull',stage),hull,compact:Boolean(options.compact),flagUrl:flagSource(options.flagUrl),sailColor:sailColor(group?.flag),
      layers:moduleIds.map(id=>{
        const [x,y,width]=hull.anchors[id];
        return {id,label:labels[id],level:levels[id],src:asset(id,levels[id]),x,y,width,selected:id===activeFacility};
      })
    };
  }

  // Coordinates in the five original hull canvases. Cosmetics never own sails or deck levels.
  const trimProfiles=[
    {rail:'M91 129 Q108 143 213 141 L262 134',stripe:'M94 138 Q132 153 261 142',ports:[121,144,219,143]},
    {rail:'M34 119 Q61 144 167 135 L220 126',stripe:'M42 132 Q72 153 211 140',ports:[62,141,179,137],bow:'35 121'},
    {rail:'M38 118 Q61 146 185 136 L238 124',stripe:'M47 135 Q83 157 229 140',ports:[72,142,190,140],bow:'38 120',stern:'213 112'},
    {rail:'M34 145 Q74 172 180 166 L251 151',stripe:'M51 167 Q100 196 245 171',ports:[75,174,211,171],bow:'38 151',stern:'223 143'},
    {rail:'M31 154 Q73 186 186 176 L254 159',stripe:'M43 177 Q111 206 246 184',ports:[64,183,218,183],bow:'36 162',stern:'222 149'}
  ];
  const trimCache=new Map();
  function hullTrim({stage:n,hull,appearance}){
    const key=appearance+n;
    if(trimCache.has(key))return trimCache.get(key);
    const {rail,stripe,ports:[x,y,x2,y2],bow,stern}=trimProfiles[n-1];
    const color={classic:'#b33222',corsair:'#651931',naval:'#2d5268'}[appearance];
    const ports=Array.from({length:n+2},(_,i)=>{
      const t=i/(n+1),cy=y+(y2-y)*t+5*Math.sin(t*Math.PI);
      return `<g class="crew-porthole" transform="translate(${(x+(x2-x)*t).toFixed(2)} ${cy.toFixed(2)})">
        <circle r="${n>3?4.5:3.7}" fill="#e8a542" stroke="#2b1515" stroke-width="1.4"/>
        <circle r="2.5" fill="#291c22"/><path d="M-1 0l1 -1" stroke="#cf9971" stroke-width="1"/>
      </g>`;
    }).join('');
    const svg=`<svg class="crew-hull-trim" viewBox="0 0 ${hull.width} ${hull.height}" aria-hidden="true">
     <g fill="none" stroke-linecap="round" stroke-linejoin="round">
     <path d="${rail}" stroke="#321619" stroke-width="7"/><path d="${rail}" stroke="${color}" stroke-width="5"/>
     <path d="${rail}" transform="translate(0,-2.5)" stroke="#ffd481" stroke-width="1.7"/>
     <path d="${stripe}" stroke="#2c1818" stroke-width="4"/><path d="${stripe}" stroke="#edaa40" stroke-width="${n>2?2.8:1.6}"/>
     ${ports}
     ${n>1?`<g transform="translate(${bow}) scale(${.72+.12*n})" fill="#f8b941" stroke="#3c1b21" stroke-width="1.3">
     <path d="M14 12L-16 -9L-5 -7L-12 -15Q0 -13 1 -3L14 1L7 4L19 9Z"/>
     <path d="M5 4L-6 -7L9 3" stroke="#fff4ac" fill="none"/>${n>2?'<path d="M5 2Q14 -10 25 -8L14 0L21 -1L11 6Z"/><circle cx="5" cy="3" r="5"/><circle cx="5" cy="3" r="3" fill="#c63c26"/>':''}</g>`:''}
     ${n>2?`<g transform="translate(${stern}) rotate(-8)" fill="#ffc96c" stroke="#40231a" stroke-width="1">
     <path d="M-14 5H15L13 12H-12Z" fill="${color}"/>
     <path d="M-13 0H-8V6H-13ZM-5 0H0V6H-5ZM3 0H8V6H3ZM11 0H16V6H11Z"/>
     ${n>3?'<path d="M-18 0L-12 -5H13L20 0Z" fill="'+color+'"/><path d="M-19 0H20" stroke="#ffd987" stroke-width="2"/>':''}
     ${n>4?'<path d="M-12 -5L0 -15L14 -5Z"/><circle cy="-8" r="3" fill="#9a1c1b"/>':''}</g>`:''}
     </g></svg>`;
    trimCache.set(key,svg);
    return svg;
  }

  function render(group,options={}){
    const scene=describe(group,options);
    const hull=scene.hull;
    const selected=scene.activeFacility==='hull';
    const hullImage='<img class="crew-ship-hull" src="'+scene.hullSrc+'" width="'+hull.width+'" height="'+hull.height+'" alt="" draggable="false" decoding="async">';
    const paints=scene.appearance==='classic'?'':
      '<img class="crew-ship-paint crew-ship-paint-sails" src="'+scene.hullSrc+'" alt="" aria-hidden="true" draggable="false" decoding="async" style="clip-path:inset(0 0 '+(100-hull.sailCut)+'% 0)">'+
      '<img class="crew-ship-paint crew-ship-paint-hull" src="'+scene.hullSrc+'" alt="" aria-hidden="true" draggable="false" decoding="async" style="clip-path:inset('+hull.paintCut+'% 0 0 0)">';
    const layers=scene.layers.map(layer=>
      '<img class="crew-ship-installation" data-vessel-layer="'+layer.id+'" data-level="'+layer.level+'" data-vessel-selected="'+layer.selected+'" src="'+layer.src+'" alt="" aria-hidden="true" draggable="false" decoding="async" style="left:'+layer.x+'%;top:'+layer.y+'%;width:'+layer.width+'%">'
    ).join('');
    const designs=scene.flagUrl?hull.sails.filter(sail=>sail[4]!==false).map(([x,y,width,height])=>{
      const size=Math.min(width,height),left=x+(width-size)/2,top=y+(height-size)/2;
      return '<img class="crew-ship-sail-design" src="'+escape(scene.flagUrl)+'" alt="" draggable="false" style="left:'+(left/hull.width*100)+'%;top:'+(top/hull.height*100)+'%;width:'+(size/hull.width*100)+'%;height:'+(size/hull.height*100)+'%">';
    }).join(''):'';
    const sails=scene.flagUrl?'<span class="crew-ship-sails" aria-hidden="true" style="--sail-mask:url('+ASSET_ROOT+'ship/sails-'+scene.stage+'.svg);--sail-color:'+scene.sailColor+'">'+designs+'<img class="crew-ship-sail-shading" src="'+scene.hullSrc+'" alt="" draggable="false" decoding="async"></span>':'';
    const flag=scene.flagUrl?'<span class="crew-ship-flag" style="left:'+hull.flag[0]+'%;top:'+hull.flag[1]+'%;background:'+scene.sailColor+'"><img src="'+escape(scene.flagUrl)+'" alt="" draggable="false"></span>':'';
    const description='Navio '+appearances[scene.appearance].label+', casco nível '+scene.stage+', capacidade '+scene.capacity+(scene.activeFacility?', '+labels[scene.activeFacility]+' nível '+scene.levels[scene.activeFacility]:'')+(scene.isPreview?', prévia da melhoria':'');
    return '<figure class="crew-ship-scene'+(scene.compact?' crew-ship-scene-compact':'')+'" data-stage="'+scene.stage+'" data-appearance="'+scene.appearance+'" data-preview="'+scene.isPreview+'" role="img" aria-label="'+escape(description)+'">'+
      '<div class="crew-ship-vessel" aria-hidden="true" style="--ship-height:'+hull.displayHeight+'%;--hull-ratio:'+hull.width+'/'+hull.height+';--ship-width-fit:'+(hull.height/hull.width*.96).toFixed(5)+'">'+
      '<span class="crew-ship-water" aria-hidden="true"></span>'+
      '<span class="crew-ship-body" data-vessel-selected="'+selected+'">'+hullImage+paints+'</span>'+
      sails+(options.crewTrim?hullTrim(scene):'')+layers+flag+'</div></figure>';
  }

  const api=Object.freeze({render,describe,facilities,appearances});
  root.MareCrewVessel=api;
  if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof globalThis!=='undefined'?globalThis:this);
