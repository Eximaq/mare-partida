'use strict';
/* Shared, DOM-only tooltip presentation. Item rules and skill data stay with their owners. */
((root) => {
  const labels={attackSpeedPercent:'Velocidade de ataque',critDamage:'Dano crítico',...root.MareAkumaPassives?.labels,attack:'Ataque',defense:'Defesa',hp:'Vida',energy:'Energia',crit:'Crítico',strength:'Força',dexterity:'Destreza',vitality:'Vitalidade',intelligence:'Inteligência',spirit:'Espírito',bonus_attack:'Ataque',bonus_defense:'Defesa',bonus_hp:'Vida',bonus_max_hp:'Vida máxima',bonus_energy:'Energia',bonus_crit:'Crítico',bonus_strength:'Força',bonus_dexterity:'Destreza',bonus_vitality:'Vitalidade',bonus_intelligence:'Inteligência',bonus_spirit:'Espírito',healing_received_percent:'Cura recebida',max_hp_percent:'Vida máxima',impact_resistance_percent:'Resistência a impacto',move_speed_percent:'Velocidade',evasion_percent:'Esquiva',physical_defense_percent:'Defesa física'};
  const escape=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  function cooldownLabel(seconds){
    return Number.isFinite(seconds)&&seconds>0?Math.ceil(seconds)+' s':'Sem recarga';
  }
  function describe(value){
    return String(value??'')
      .replace(/no tile conjurado/gi,'na posição escolhida')
      .replace(/(Alvo selecionado — alcance de )?(\d+(?:[.,]\d+)?(?:\s*[×x]\s*\d+(?:[.,]\d+)?)?)\s*tiles?\b(?:\s*\(\d+\s*px\))?/gi,(match,target,distance)=>
        target?match:distance.replaceAll('.',',')+' '+(distance==='1'?'passo':'passos'))
      .replace(/\bstun\b/gi,'atordoamento')
      .replace(/\bticks de sangramento\b/gi,'aplicações de sangramento');
  }
  const percent=key=>key==='attackSpeedPercent'||key==='critDamage'||key==='crit'||key==='bonus_crit'||key.endsWith('_percent')||(key in (root.MareAkumaPassives?.labels||{})&&root.MareAkumaPassives.percent(key));
  const preciseStat=new Intl.NumberFormat('pt-BR',{maximumFractionDigits:1});
  const display=(key,value,durability)=>Number.isFinite(durability)&&['attack','defense'].includes(key)&&!Number.isInteger(value)?preciseStat.format(value):`${Math.ceil(value)}${percent(key)?'%':''}`;
  function filterCleanStats(stats){
    const flat={...stats,...(stats?.attributes||{})};delete flat.attributes;
    return Object.fromEntries(Object.entries(flat).filter(([key,value])=>labels[key]&&typeof value==='number'&&Number.isFinite(value)&&value!==0).map(([key,value])=>[key,percent(key)?value*100:value]));
  }
  function potentialHTML(item){if(!item?.gear&&item?.generation===undefined&&item?.potential===undefined)return '';if(item.potential===null||!Number.isInteger(item.potential))return '<small class="equipment-legacy" title="Atributos antigos preservados, sem estimativa de potencial">Legado · qualidade preservada</small>';const p=Math.max(0,Math.min(100,item.potential));return '<div class="equipment-potential" role="progressbar" aria-label="Potencial" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+p+'" title="Qualidade natural entre 0% e 100%. Refino e pérolas são separados."><span style="width:'+p+'%"></span><b>Potencial '+p+'%</b></div>';}
  const pearlColors={strength:'#ff6868',spirit:'#c58aff',vitality:'#ffab55',dexterity:'#75dc91',intelligence:'#73b8ff'};
  function durabilityHTML(item){
    if(!Number.isFinite(item?.durability))return '';
    const F=root.MareForge,percent=F.durabilityOf(item)/F.hitsPerPercent;
    const fmt=new Intl.NumberFormat('pt-BR',{maximumFractionDigits:3});
    const rates=F.efficiency(item),tone=percent>=80?'good':percent>=40?'fair':percent>=20?'worn':'low';
    return `<div class="equipment-durability" data-condition="${tone}"><strong>Durabilidade: ${fmt.format(percent)}% / 100%</strong><div class="equipment-durability-bar" aria-hidden="true"><span style="width:${percent}%"></span></div>${percent<80?`<small>Eficiência · Ataque ${fmt.format(rates.attack*100)}% · Defesa ${fmt.format(rates.defense*100)}%</small>`:''}</div>`;
  }
  function pearlsHTML(item){if(!Array.isArray(item?.sockets))return '';const catalog=root.MareForge?.pearlById||{};const circle=id=>'<span class="equipment-pearl-dot '+(id?'filled':'empty')+'" style="--pearl-color:'+(pearlColors[catalog[id]?.attribute]||'#bdbdbd')+'" aria-label="'+escape(id?(catalog[id]?.name||id):'Encaixe vazio')+'"></span>';return '<section class="equipment-pearls"><strong>Pérolas — '+item.sockets.filter(Boolean).length+'/'+item.sockets.length+' encaixes ocupados</strong><div class="equipment-pearl-sockets">'+item.sockets.map(circle).join('')+'</div>'+item.sockets.filter(Boolean).map(id=>{const p=catalog[id];return '<div class="equipment-pearl-line" style="color:'+(pearlColors[p?.attribute]||'#bdbdbd')+'">'+circle(id)+'<span>'+escape(p?p.name+' - +'+Number((p.percent*100).toFixed(4))+'% de '+root.MareForge.names[p.attribute]:id+' — efeito legado não identificado')+'</span></div>';}).join('')+'</section>';}
  function itemColumn(item,{equipped=false}={}){
    const rarity=item.rarity||'common',stats=filterCleanStats(item.stats||{}),allowed=item.allowed!==false;
    const fruit=item.slot==='akuma_no_mi'||item.type==='akuma_no_mi'||!!item.fruitId;
    const progression=fruit?(Number.isInteger(item.tier)&&item.tier>=1&&item.tier<=5?' · Tier '+item.tier+'/5':''):item.kind?.endsWith('fragment')?' · Material':item.gear&&!item.showLevel?'':' · LV '+escape(item.level||1);
    return `<section class="game-tip-column"><div class="game-tip-kicker">${equipped?'EQUIPADO AGORA':'ITEM EM FOCO'}</div>${item.icon?'<div class="game-tip-item-icon">'+(root.MareUI?.art({icon:item.icon,name:item.name})||'')+'</div>':''}<h3 class="game-tip-name rarity-${escape(rarity)}${equipped?' game-tip-equipped-name':''}">${escape(item.name)}</h3><div class="game-tip-meta">${escape(item.rarityName||rarity)}${item.family==='basic'?' · Básico de origem Comum':''}${progression}${item.rank?' · RANK '+escape(item.rank):''}</div>${item.quantity>1||item.kind?.endsWith('fragment')?'<div class="game-tip-quantity">Quantidade: '+escape(item.quantity)+'</div>':''}${item.binding?'<div class="game-tip-muted">'+escape(item.binding)+'</div>':''}${item.className?`<div class="game-tip-class ${allowed?'allowed':'blocked'}">Somente ${escape(item.className)}</div>`:''}${item.gear&&item.levelAllowed===false?'<div class="game-tip-class blocked">Requer nível '+escape(item.requiredLevel||item.level||1)+(equipped?' · Equipamento inativo':'')+'</div>':''}${potentialHTML(item)}<div class="game-tip-stats">${Object.entries(stats).map(([key,value])=>`<div><span>${escape(labels[key])}</span><b>+${escape(display(key,value,item.durability))}</b></div>`).join('')||(item.kind?.endsWith('fragment')?'':'<div class="game-tip-muted">Sem bônus de atributo</div>')}</div>${root.MareEquipmentSetsUI?.render(item.equipmentSet,{compact:true})||''}${pearlsHTML(item)}${durabilityHTML(item)}${item.power!=null?`<div class="game-tip-power">⚡ ${escape(item.power)}</div>`:''}${!item.gear&&item.description?`<p class="game-tip-description">${escape(describe(item.description))}</p>`:''}${item.origin?`<div class="game-tip-muted">Origem: ${escape(item.origin)}</div>`:''}</section>`;
  }
  function comparison(hovered,equipped){
    const left=filterCleanStats(hovered.stats||{}),right=filterCleanStats(equipped.stats||{});
    const rows=[...new Set([...Object.keys(left),...Object.keys(right)])].map(key=>[key,(left[key]||0)-(right[key]||0)]).filter(([,delta])=>Math.abs(delta)>1e-9);
    const score=(hovered.power||0)-(equipped.power||0);
    return `<div class="game-tip-compare"><strong>Comparando com ${escape(equipped.typeName||'o item')} equipado.</strong>${rows.map(([key,delta])=>`<div><span>${escape(labels[key])}</span><b class="${delta>0?'positive':'negative'}">${delta>0?'+':'−'}${escape(display(key,Math.abs(delta)))}</b></div>`).join('')||'<div class="game-tip-muted">Atributos iguais</div>'}<div class="game-tip-score"><span>⚡ Poder</span><b class="${score>0?'positive':score<0?'negative':'neutral'}">${score>0?'+':score<0?'−':''}${Math.abs(score)}</b></div></div>`;
  }
  function itemHTML(hovered,equipped){
    const details=itemColumn(hovered);
    const equippedDetails=equipped?itemColumn(equipped,{equipped:true})+comparison(hovered,equipped):'';
    return `<div class="game-tooltip-grid ${equipped?'with-comparison':''}">${details}${equippedDetails}</div>`;
  }
  function skillHTML(skill){
    const description=escape(describe(skill.description)).replace(/(\d+(?:[.,]\d+)?(?:\s*(?:%|°|s\b|passos?\b|tiles?\b))?)/gi,'<strong class="game-tip-number">$1</strong>');
    const tone=skill.damageType==='magic'?'magic':skill.damageType==='physical'?'physical':'';
    return `<section class="game-tip-skill ${tone}"><div class="game-tip-kicker">${skill.passive?'TALENTO PASSIVO':'HABILIDADE '+escape(skill.key||'')}</div><h3 class="game-tip-name">${escape(skill.name)}</h3><div class="game-tip-skill-meta">${skill.passive?'<span>Efeito permanente</span>':`<span>Recarga <b>${cooldownLabel(skill.cooldown)}</b></span><span>Custo <b>${skill.costText?escape(skill.costText):skill.cost?`${escape(Math.ceil(skill.cost))} ${escape(skill.resource||'Energia')}`:'Sem custo'}</b></span>`}</div><p>${description}</p></section>`;
  }
  function helpHTML(data){return data.compact?'<p>'+escape(data.description)+'</p>':'<section class="game-tip-help"><div class="game-tip-kicker">GUIA DO PERSONAGEM</div><h3 class="game-tip-name">'+escape(data.title)+'</h3><p>'+escape(data.description)+'</p></section>';}
  function compendiumHTML(f){if(!f)return '';return '<section class="game-tip-compendium"><div class="game-tip-kicker">COMPÊNDIO DE AKUMA NO MI</div><h3 class="game-tip-name rarity-'+escape(f.rarity)+'">'+escape(f.name)+'</h3><div class="game-tip-meta">Rank '+escape(f.rank)+' · '+escape(f.rarityName)+' · '+escape(f.type)+'</div><p class="game-tip-description">'+escape(describe(f.description))+'</p><small>'+escape(f.state)+'</small></section>';}
  function attach(resolve){
    const node=document.createElement('div');node.id='gameTooltip';node.className='game-tooltip hidden';node.setAttribute('role','tooltip');document.body.append(node);
    let target=null;
    function place(x,y){const gap=16,margin=8,scale=root.MareUI?.hudScaleFor?.(node)||1;node.style.left='0px';node.style.top='0px';const box=node.getBoundingClientRect();let left=x+gap,top=y+gap;if(left+box.width>innerWidth-margin)left=x-box.width-gap;if(top+box.height>innerHeight-margin)top=y-box.height-gap;node.style.left=`${Math.max(margin,Math.min(left,innerWidth-box.width-margin))/scale}px`;node.style.top=`${Math.max(margin,Math.min(top,innerHeight-box.height-margin))/scale}px`;}
    function show(element,event){const data=resolve(element);if(!data){hide();return;}target=element;node.classList.toggle('game-tooltip-compact',data.kind==='help'&&data.compact===true);node.innerHTML=data.kind==='compendium'?compendiumHTML(data.fruit):data.kind==='help'?helpHTML(data):data.kind==='skill'?skillHTML(data.skill):itemHTML(data.item,data.equipped);node.classList.remove('hidden');root.MareUI?.inspectImages(node);element.setAttribute('aria-describedby','gameTooltip');const rect=element.getBoundingClientRect();place(event?.clientX??rect.right,event?.clientY??rect.top);}
    function hide(){if(target)target.removeAttribute('aria-describedby');target=null;node.classList.add('hidden');}
    const selector='[data-market-item], [data-social-item], [data-profile-slot], [data-compendium-fruit], [data-studio-help], [data-kairoseki-help], [data-voyage-xp-help],[data-forge-piece], [data-item], [data-inv-slot], [data-talent-select], [data-haki-toggle], [data-haki-cast], #skill1, #skill2, #skill3, #classSkill1, #classSkill2, #zoanTransform';
    document.addEventListener('pointerover',event=>{const element=event.target.closest?.(selector);if(element&&element!==target)show(element,event);});
    document.addEventListener('pointermove',event=>{if(target){if(!target.isConnected){hide();return;}place(event.clientX,event.clientY);}});
    document.addEventListener('pointerout',event=>{if(target&&event.target.closest?.(selector)===target&&!target.contains(event.relatedTarget))hide();});
    document.addEventListener('focusin',event=>{const element=event.target.closest?.(selector);if(element)show(element);});
    document.addEventListener('focusout',event=>{if(event.target===target)hide();});
    const touchDetails='[data-studio-help],[data-social-profile-item],[data-kairoseki-help],[data-voyage-xp-help],[data-forge-piece]';
    window.addEventListener('keydown',event=>{if(event.key==='Escape'&&target?.matches(touchDetails+', [data-market-item]')){hide();event.preventDefault();event.stopImmediatePropagation();}},true);
    document.addEventListener('click',event=>{const element=event.target.closest?.(touchDetails);if(element)show(element);else if(target?.matches(touchDetails))hide();});
    document.addEventListener('scroll',event=>{
      if(!target)return;
      const scroller=event.target;
      if(target===document.activeElement&&scroller.contains?.(target)){
        const rect=target.getBoundingClientRect();
        const bounds=scroller.getBoundingClientRect?.()||{top:0,left:0,bottom:innerHeight,right:innerWidth};
        if(rect.bottom>bounds.top&&rect.top<bounds.bottom&&rect.right>bounds.left&&rect.left<bounds.right){
          place(rect.right,Math.max(rect.top,bounds.top));
          return;
        }
      }
      hide();
    },true);
    return {hide,refresh(){if(target?.isConnected)show(target);else hide();}};
  }
  root.MareTooltips={pearlsHTML,potentialHTML,filterCleanStats,describe,cooldownLabel,itemHTML,skillHTML,helpHTML,compendiumHTML,attach};
  if(typeof module!=='undefined')module.exports=root.MareTooltips;
})(globalThis);
