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
      '<span class="crew-ship-body" data-vessel-selected="'+selected+'">'+hullImage+paints+'</span>'+sails+layers+flag+'</div></figure>';
  }

  const api=Object.freeze({render,describe,facilities,appearances});
  root.MareCrewVessel=api;
  if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof globalThis!=='undefined'?globalThis:this);
