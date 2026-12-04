'use strict';
((root)=>{
  let detach=()=>{};
  const views=new Map(),WIDTH=960,HEIGHT=1360,ICON_SIZE=96,MIN_ZOOM=.58,MAX_ZOOM=1.8;
  const clampZoom=s=>Math.max(MIN_ZOOM,Math.min(MAX_ZOOM,Number.isFinite(s)?s:1));
  // Overview may fit below the manual zoom floor. Otherwise a short window
  // necessarily loses the final talents even after choosing “Enquadrar”.
  function overview(width,height,frame={width:WIDTH,height:HEIGHT}){
    const w=Math.max(1,width),h=Math.max(1,height),s=Math.min(MAX_ZOOM,w/frame.width,h/frame.height)*.96;
    return {s,x:(w-frame.width*s)/2,y:(h-frame.height*s)/2,w,h,anchor:'fit'};
  }
  // Reserve readable rows in the actual viewport before converting back to
  // canvas coordinates. Zoom then scales art and text together, without
  // enlarging text into the next row when the overview is fitted.
  function presentation(width,height){
    const w=Math.max(1,width*.96),h=Math.max(1,height*.96),scale=h/HEIGHT;
    const compact=Math.min(1,h/620),unit=v=>v/scale;
    const gutter=Math.max(w*.1,(w<440?34:52)*compact),right=Math.max(w*.05,8*compact),column=(w-gutter-right)/3;
    // Long exclusive names need a third line on phones; reserve it in the
    // special bands rather than letting the text spill into branch legends.
    const labelLines=column>=185*compact?1:2,specialLabelLines=labelLines===1?1:3;
    const labelLine=16*compact,caption=10*compact,legend=(labelLines===1?30:40)*compact,padding=8*compact;
    const rowText=2*compact+labelLine*labelLines,specialText=2*compact+labelLine*specialLabelLines,rootText=20*compact;
    const reserved=padding*2+caption*2+legend+5*rowText+2*specialText+rootText;
    const icon=Math.min(58*compact,Math.max(1,(h-reserved)/8));
    const columns=[0,1,2].map(i=>unit(gutter+column*(i+.5))),row=icon+rowText,specialRow=icon+specialText;
    let y=(h-(8*icon+reserved))/2+padding;
    const band=()=>{const top=y,center=y+caption+icon/2;y+=caption+specialRow;return {top:unit(top),height:unit(caption+specialRow),center:unit(center)};};
    const final=band(),legendTop=y;y+=legend;
    const common=[];for(const tier of [4,3,2]){common[tier]=unit(y+icon/2);y+=row;}
    const mid=band();for(const tier of [1,0]){common[tier]=unit(y+icon/2);y+=row;}
    return {
      width:unit(w),height:HEIGHT,columns,common,final,mid,rootY:unit(y+icon/2),
      gutter:unit(gutter),right:unit(right),legendTop:unit(legendTop),legendHeight:unit(legend),
      iconSize:unit(icon),labelLines,specialLabelLines,labelWidth:unit(column-8*compact),labelOffset:unit(icon/2+compact),
      labelFont:unit(14*compact),labelLine:unit(labelLine),legendFont:unit(14*compact),
      captionFont:unit(14*compact),tierFont:unit(13*compact),rootFont:unit(16*compact),
      rootLabelOffset:unit(icon/2+compact),rootLabelWidth:unit(Math.min(w-16*compact,210*compact)),
      rankFont:unit(11*compact),rankHeight:unit(13*compact),rankWidth:unit(38*compact),rankOffset:unit(icon/2-12*compact),
      smallGap:unit(2*compact)
    };
  }
  const iconPaths={blade:'M8 32 30 8l4 4L12 36m-5-8 9 9M6 37l5-5',heart:'M21 36S5 25 5 15C5 4 18 3 21 12 25 3 37 4 37 15c0 10-16 21-16 21Z',shield:'M21 4 36 10v12c0 9-15 16-15 16S6 31 6 22V10Z M21 12v17m-7-9h14',star:'m21 3 5 12 13 1-10 9 3 14-11-7-11 7 3-14L3 16l13-1Z',flame:'M24 3c5 13-10 12-5 22 3-1 5-5 5-8 13 11 10 22-3 22C4 39 2 22 13 13c-1 9 2 10 2 10S12 9 24 3Z',anchor:'M21 12v25M10 18h22M5 26c0 15 32 15 32 0M5 26l-2 7m2-7 7 3m25-3 2 7m-2-7-7 3M21 3a5 5 0 1 0 0 10 5 5 0 0 0 0-10Z',eye:'M3 21s8-13 18-13 18 13 18 13-8 13-18 13S3 21 3 21Zm18-6a6 6 0 1 0 0 12 6 6 0 0 0 0-12Z'};
  const glyph=(id)=>`<svg viewBox="0 0 42 42" aria-hidden="true"><path d="${iconPaths[id]||iconPaths.star}"/></svg>`;
  function layout(tree,frame){
    if(frame?.columns){
      const positions={root:{x:frame.columns[1],y:frame.rootY},bridgeStart:{x:frame.columns[1],y:frame.mid.top+frame.mid.height},bridgeEnd:{x:frame.columns[1],y:frame.mid.top},finalGate:{x:frame.columns[1],y:frame.final.top+frame.final.height}};
      tree.branches.forEach((b,i)=>b.nodes.forEach((n,t)=>positions[n.id]={x:frame.columns[i],y:frame.common[t]}));
      tree.keystones.forEach((n,i)=>positions[n.id]={x:frame.columns[i],y:frame.mid.center});
      tree.ultimates.forEach((n,i)=>positions[n.id]={x:frame.columns[i],y:frame.final.center});return positions;
    }
    const positions={root:{x:480,y:1225},bridgeStart:{x:480,y:845},bridgeEnd:{x:480,y:665},finalGate:{x:480,y:175}};
    tree.branches.forEach((b,i)=>b.nodes.forEach((n,t)=>positions[n.id]={x:[180,480,780][i],y:[1085,920,590,425,260][t]}));
    tree.keystones.forEach((n,i)=>positions[n.id]={x:[180,480,780][i],y:755});
    tree.ultimates.forEach((n,i)=>positions[n.id]={x:[180,480,780][i],y:55});return positions;
  }

  // Class-specific templates preserve canonical talent IDs and saved investments.
  const iconFor=stat=>/HP|hpPct|healing|health|lifesteal/.test(stat)?'heart':/def|mitig|shield/.test(stat)?'shield':/moveSpeed|evasion|speed/.test(stat)?'boots':/crit|accuracy|range/.test(stat)?'eye':/element|magic|energy|Energy|aoe/.test(stat)?'flame':/rare/.test(stat)?'fruit':'sword';
  const iconPath=id=>'assets/ui/talents/cutouts/talent_'+id+'.png';
  const specialIconPath=id=>'assets/ui/talents/special/'+id+'.png';
  const TALENT_TREE_CONFIG=Object.fromEntries(Object.entries(root.MareTalents.trees).map(([id,tree])=>{
    const p=layout(tree);
    return [id,{classId:id,nodes:[
      ...tree.branches.flatMap(b=>b.nodes.map(n=>({...n,type:n.stat,kind:'common',icon:iconPath(iconFor(n.stat)),maxLevel:n.maxRank,currentLevel:0,...p[n.id],requires:n.requires.map(r=>({...r})),gates:{keystone:n.tier>=2,branchLimit:2}}))),
      ...tree.keystones.map(n=>({...n,type:'special',kind:'mid',icon:specialIconPath(n.id),maxLevel:1,currentLevel:0,...p[n.id],requires:[],gates:{commonPoints:10,exclusive:'keystone'}})),
      ...tree.ultimates.map(n=>({...n,type:'ultimate',kind:'final',icon:specialIconPath(n.id),maxLevel:1,currentLevel:0,...p[n.id],requires:[],requiresAny:tree.branches.map(b=>({id:b.nodes[4].id,level:5})),gates:{commonPoints:50,keystone:true,exclusive:'ultimate'}}))
    ]}];
  }));
  function configFor(game,draft,frame){
    const T=root.MareTalents,tree=T.getTree(game.classId),config=TALENT_TREE_CONFIG[game.classId],p=layout(tree,frame);
    const nodes=config.nodes.map(n=>{
      const currentLevel=n.kind==='common'?(draft.nodes[n.id]||0):Number(draft[n.kind==='mid'?'keystone':'ultimate']===n.id);
      const dependency=T.eligibility(game,draft,n.id),plan=T.invest(game,draft,n.id),max=currentLevel>=n.maxLevel;
      return {...n,...p[n.id],currentLevel,isUnlocked:dependency.ok||max,state:max?'max':dependency.ok?'available':'locked',canInvest:plan.ok,reason:plan.message||'',selected:false};
    });
    const edges=[],rank=id=>draft.nodes[id]||0,link=(from,to,active)=>edges.push({from,to,active,a:p[from],b:p[to]});
    for(const b of tree.branches){
      link('root',b.nodes[0].id,true);
      link(b.nodes[0].id,b.nodes[1].id,rank(b.nodes[0].id)>=5);
      const source=rank(b.nodes[1].id)>0?b.nodes[1].id:rank(b.nodes[0].id)>0?b.nodes[0].id:b.nodes[1].id;
      link(source,'bridgeStart',rank(source)>0&&T.commonSpent(draft)>=10);
      link('bridgeEnd',b.nodes[2].id,!!draft.keystone&&rank(b.nodes[1].id)>=5);
      for(let i=2;i<4;i++)link(b.nodes[i].id,b.nodes[i+1].id,rank(b.nodes[i].id)>=5&&!!draft.keystone);
      link(b.nodes[4].id,'finalGate',rank(b.nodes[4].id)>=5&&T.commonSpent(draft)>=50&&!!draft.keystone);
    }
    const finalReady=T.commonSpent(draft)>=50&&!!draft.keystone&&tree.branches.some(b=>rank(b.nodes[4].id)>=5);
    for(const u of tree.ultimates)link('finalGate',u.id,finalReady&&(!draft.ultimate||draft.ultimate===u.id));
    for(const k of tree.keystones){link('bridgeStart',k.id,T.commonSpent(draft)>=10&&(!draft.keystone||draft.keystone===k.id));link(k.id,'bridgeEnd',draft.keystone===k.id);}
    return {...config,...frame,nodes,edges,root:p.root};
  }
  const images=new Map();
  function getImage(path,repaint){
    let entry=images.get(path);
    if(!entry){const image=new Image();entry={image,ready:false,callbacks:new Set()};images.set(path,entry);image.onload=()=>{
      if(typeof document!=='undefined'){const scratch=document.createElement('canvas');scratch.width=image.naturalWidth;scratch.height=image.naturalHeight;const scan=scratch.getContext('2d',{willReadFrequently:true});scan.drawImage(image,0,0);const pixels=scan.getImageData(0,0,scratch.width,scratch.height).data;let x0=scratch.width,y0=scratch.height,x1=-1,y1=-1;for(let y=0;y<scratch.height;y++)for(let x=0;x<scratch.width;x++)if(pixels[(y*scratch.width+x)*4+3]>8){x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);}if(x1>=0)image.talentBounds={x:x0,y:y0,w:x1-x0+1,h:y1-y0+1};}
      entry.ready=true;for(const fn of entry.callbacks)fn();entry.callbacks.clear();};image.onerror=()=>{entry.retries=(entry.retries||0)+1;if(entry.retries<=2){image.src=path+(path.includes('?')?'&':'?')+'retry='+entry.retries;}else entry.callbacks.clear();};image.src=path;}
    if(!entry.ready&&repaint)entry.callbacks.add(repaint);
    return entry.ready?entry.image:null;
  }
  function renderTalentTree(ctx,config,offsetX=0,offsetY=0,repaint){
    ctx.save();ctx.translate(offsetX,offsetY);ctx.lineWidth=3;
    const iconSize=config.iconSize||ICON_SIZE;
    for(const edge of config.edges){
      ctx.strokeStyle=edge.active?'#f3ca40':'#1a365d';ctx.shadowBlur=edge.active?10:0;ctx.shadowColor='#f3ca40';
      ctx.beginPath();ctx.moveTo(edge.a.x,edge.a.y);const mid=(edge.a.y+edge.b.y)/2;ctx.bezierCurveTo(edge.a.x,mid,edge.b.x,mid,edge.b.x,edge.b.y);ctx.stroke();
    }
    ctx.shadowBlur=0;
    const drawIcon=(path,x,y,locked)=>{
      const img=getImage(path,repaint);ctx.save();
      ctx.filter=locked?'grayscale(100%) opacity(50%)':'none';
      // Trim transparent margins without stretching the original artwork.
      ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
      if(img){const b=img.talentBounds||{x:0,y:0,w:img.naturalWidth||img.width,h:img.naturalHeight||img.height},scale=iconSize/Math.max(b.w,b.h),w=b.w*scale,h=b.h*scale;ctx.drawImage(img,b.x,b.y,b.w,b.h,x-w/2,y-h/2,w,h);}
      else{ctx.strokeStyle='#547887';ctx.beginPath();ctx.arc(x,y,iconSize/2,0,Math.PI*2);ctx.stroke();}
      ctx.restore();
    };
    drawIcon(iconPath('anchor'),config.root.x,config.root.y,false);
    for(const n of config.nodes){
      drawIcon(n.icon,n.x,n.y,n.state==='locked');
      const rw=config.rankWidth||58,rh=config.rankHeight||20,ry=config.rankOffset??50;
      ctx.fillStyle='rgba(4,17,32,.92)';ctx.fillRect(n.x-rw/2,n.y+ry,rw,rh);ctx.strokeStyle=n.state==='locked'?'#365b72':n.state==='max'?'#f3ca40':'#bda15d';ctx.lineWidth=1;ctx.strokeRect(n.x-rw/2,n.y+ry,rw,rh);
      ctx.fillStyle=n.state==='locked'?'#93afc1':n.state==='max'?'#f3ca40':'#fff3cc';ctx.font='bold '+(config.rankFont||Math.max(14,11/(config.visualScale||1)))+'px Arial';ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.fillText(n.currentLevel+'/'+n.maxLevel,n.x,n.y+ry+rh/2);
    }
    ctx.restore();
  }
  function hitTest(config,x,y){const radius=(config.iconSize||ICON_SIZE)/2;return config.nodes.find(n=>Math.abs(n.x-x)<=radius&&Math.abs(n.y-y)<=radius)||null;}

  const classPresentation={
    sword:{icon:'sword',description:'Aprimore suas técnicas com a lâmina e desperte o verdadeiro caminho do espadachim.'},
    brawler:{icon:'star',description:'Transforme disciplina e força bruta em golpes capazes de romper qualquer defesa.'},
    gunner:{icon:'eye',description:'Domine a distância, encontre sua abertura e faça cada disparo contar.'},
    rogue:{icon:'boots',description:'Mova-se entre as brechas da guarda e vença com precisão e agilidade.'},
    cyborg:{icon:'shield',description:'Aprimore sua blindagem e seus sistemas para resistir e dominar a batalha.'},
    strategist:{icon:'flame',description:'Conduza as forças elementais e transforme o campo de batalha a seu favor.'},
    healer:{icon:'heart',description:'Fortaleça sua presença e mantenha acesa a esperança de seus companheiros.'}
  };
  const numeric=n=>Number(n.toFixed(2)).toLocaleString('pt-BR',{maximumFractionDigits:2});
  function bonusText(node,rank){
    const percentage=root.MareTalents.describeNode(node).includes('%');
    return '+'+numeric(node.value*rank*(percentage?100:1))+(percentage?'%':'')+' '+node.name.replace(/ [IVX]+$/,'');
  }
  function detailsFor(game,draft,selected){
    const T=root.MareTalents,tree=T.getTree(game.classId),saved=T.buildFor(game),config=configFor(game,draft);
    const item=config.nodes.find(n=>n.id===selected);if(!item)return null;
    const common=item.kind==='common',rank=common?(draft.nodes[item.id]||0):Number(draft[item.kind==='mid'?'keystone':'ultimate']===item.id);
    const savedRank=common?(saved.nodes[item.id]||0):Number(saved[item.kind==='mid'?'keystone':'ultimate']===item.id);
    const max=rank>=item.maxLevel,plan=T.invest(game,draft,item.id),requirements=[];
    const req=(text,met)=>requirements.push({text,met:!!met});
    if(common){
      if(item.tier===0)req('Conectado ao tronco central.',true);
      for(const r of item.requires){const n=T.nodes(game.classId).find(n=>n.id===r.id);req('Requer '+r.level+' pontos em '+n.name+'.',(draft.nodes[r.id]||0)>=r.level);}
      if(item.tier>=2)req('Exige um exclusivo intermediário.',!!draft.keystone);
      req('No máximo dois ramos com investimentos.',tree.branches[item.branch].nodes.some(n=>(draft.nodes[n.id]||0)>0)||T.branchCount(game.classId,draft)<2);
    }else{
      req('Requer '+(item.kind==='mid'?T.KEYSTONE_GATE:T.ULTIMATE_GATE)+' PT comuns.',T.commonSpent(draft)>=(item.kind==='mid'?T.KEYSTONE_GATE:T.ULTIMATE_GATE));
      if(item.kind==='final'){
        req('Exige um exclusivo intermediário.',!!draft.keystone);
        req('Requer 5 pontos no último tier de um ramo.',tree.branches.some(b=>(draft.nodes[b.nodes.at(-1).id]||0)>=5));
      }
      const chosen=draft[item.kind==='mid'?'keystone':'ultimate'];req('Somente um exclusivo '+(item.kind==='mid'?'intermediário.':'final.'),!chosen||chosen===item.id);
    }
    if(!max)req('Custo: '+(item.kind==='final'?T.ULTIMATE_COST:1)+' PT.',T.totalEarned(game)-T.spent(draft)>=(item.kind==='final'?T.ULTIMATE_COST:1));
    const next=common?tree.branches[item.branch].nodes[item.tier+1]:null,nextGate=next?.requires.find(r=>r.id===item.id);
    return {item,rank,savedRank,max,plan,requirements,nextRequirement:nextGate?{level:nextGate.level,max:item.maxLevel}:null,changed:rank!==savedRank,branch:common?tree.branches[item.branch].name:'Especialização '+(item.kind==='mid'?'intermediária':'final'),tier:common?'Tier '+['I','II','III','IV','V'][item.tier]:item.kind==='mid'?'Intermediário':'Final',bonus:common?bonusText(item,rank):rank?'Passiva ativa':'Não adquirido',savedBonus:common?bonusText(item,savedRank):savedRank?'Passiva ativa':'Não adquirido',nextBonus:common?bonusText(item,Math.min(item.maxLevel,rank+1)):item.description,description:common?'Aprimora '+item.name.replace(/ [IVX]+$/,'').toLowerCase()+' no combate.':item.description};
  }
  function inspectorHTML(model,E,message){
    if(!model)return '<div class="talent-empty-detail"><img src="'+iconPath('anchor')+'" alt=""><h3>Trace seu caminho</h3><p>Selecione um talento para ver seu bônus total, níveis e requisitos.</p><small>Clique para investir. Shift + clique apenas inspeciona.</small></div>';
    const m=model,n=m.item;
    return `<div class="talent-detail-title"><canvas class="talent-detail-medallion" data-talent-medallion="${n.icon}" width="256" height="256" role="img" aria-label="Ícone de ${E(n.name)}"></canvas><div><h3>${E(n.name)}</h3><div class="talent-detail-tags"><span>${E(m.branch)}</span><b>${m.tier}</b></div></div></div>
      <p class="talent-detail-description">${E(m.description)}</p>
      <div class="talent-detail-levels"><section><h4>${m.changed?'Na prévia':'Atual'}</h4><strong data-talent-current-rank>${m.rank}/${n.maxLevel}</strong><small data-talent-bonus>${E(m.bonus)}</small>${m.changed?`<small>Confirmado: ${m.savedRank}/${n.maxLevel} · ${E(m.savedBonus)}</small>`:''}</section><section><h4>Próximo</h4>${m.max?'<p>Nível máximo alcançado.</p>':`<strong>${Math.min(n.maxLevel,m.rank+1)}/${n.maxLevel}</strong>${n.kind==='common'?`<small>${E(m.nextBonus)}</small>`:''}`}</section></div>
      ${m.max?'':`<p class="talent-invest-cost">Custo: <b>${n.kind==='final'?root.MareTalents.ULTIMATE_COST:1} PT</b></p>`}
      <button type="button" class="dialog-button talent-invest-button" data-talent-add="${n.id}" ${!m.plan.ok?'disabled':''}>${m.max?'Nível máximo':'Adicionar à prévia'}</button>
      ${!m.plan.ok&&!m.max&&m.plan.message!==message?`<p class="talent-reason">${E(m.plan.message)}</p>`:''}
      <details class="talent-secondary-details talent-requirements"><summary>Requisitos e detalhes</summary><ul>${m.requirements.map(r=>`<li class="${r.met?'is-met':'is-missing'}"><span aria-hidden="true">${r.met?'✓':'•'}</span><span>${E(r.text)}</span><small>${r.met?'Atendido':'Pendente'}</small></li>`).join('')}</ul><p>${E(n.kind==='common'?root.MareTalents.describeNode(n):n.description)}</p></details>
      ${m.nextRequirement?`<p class="talent-next-requirement"><span aria-hidden="true">»</span> Próximo nó: <strong>${m.nextRequirement.level}/${m.nextRequirement.max}</strong> neste talento.</p>`:''}`;
  }

  let renderedConfig=null;
  function render({game,draft,selected,message,escapeHTML:E,canReset}){
    const T=root.MareTalents,tree=T.getTree(game.classId),saved=T.buildFor(game),available=T.totalEarned(game)-T.spent(draft),pending=T.spent(draft)-T.spent(saved),all=T.nodes(game.classId),positions=layout(tree);
    const node=all.find(n=>n.id===selected),exclusive=tree.keystones.find(k=>k.id===selected),ultimate=tree.ultimates.find(k=>k.id===selected),item=node||exclusive||ultimate;
    const plan=item?T.invest(game,draft,item.id):null,rank=node?(draft.nodes[node.id]||0):0;
    const trained=id=>id==='root'||(draft.nodes[id]||0)>0||draft.keystone===id||draft.ultimate===id;
    const config=configFor(game,draft);config.nodes.forEach(n=>n.selected=n.id===selected);renderedConfig=config;
    const button=(n,kind)=>{const p=positions[n.id],active=trained(n.id),visual=config.nodes.find(v=>v.id===n.id),allowed=visual.isUnlocked,normal=kind==='common';return `<button type="button" style="left:${p.x}px;top:${p.y}px" data-node-x="${p.x}" data-node-y="${p.y}" data-talent-select="${n.id}" class="constellation-node ${normal?'talent-node':kind==='final'?'talent-ultimate':'talent-keystone'} ${active?'is-trained is-chosen':''} ${allowed?'is-available':'is-locked'} ${visual.state==='max'?'is-max':''} ${selected===n.id?'is-selected':''}" data-node-state="${visual.state}" aria-pressed="${selected===n.id}" aria-label="${E(n.name)}. ${normal?(draft.nodes[n.id]||0)+' de 10 pontos':active?'Escolhido':kind==='final'?'Final, 3 PT':'Intermediário, 1 PT'}"><span class="node-disc" aria-hidden="true"></span><strong class="node-label">${E(n.name)}</strong></button>`;};

    const model=detailsFor(game,draft,selected);
    return `<section class="talent-window constellation-window talent-hd-window ${selected?'has-selection':''}">
      <header class="talent-heading"><div class="talent-overview-summary"><span><strong data-talent-invested>${T.spent(draft)} PT</strong> ${T.spent(draft)===1?'investido':'investidos'}</span><small>${T.commonSpent(draft)<T.KEYSTONE_GATE?"Próximo marco: "+T.KEYSTONE_GATE+" PT comuns":T.commonSpent(draft)<T.ULTIMATE_GATE?"Próximo marco: "+T.ULTIMATE_GATE+" PT comuns":"Marco final alcançado"}</small></div><div class="talent-budget"><img src="assets/ui/contracts-hd/monthly.png" alt=""><div><span><strong data-talent-points>${available} PT</strong> disponíveis</span><span>${T.branchCount(game.classId,draft)}/2 ramos utilizados</span></div></div></header>
      <div class="talent-workspace constellation-workspace">
      <section class="talent-tree-panel"><div class="constellation-toolbar"><span>Árvore de talentos ${root.MareCharacterStudio?.help('Árvore de talentos','Clique para investir. Shift + clique apenas inspeciona. Arraste para percorrer a árvore; use a roda, os botões ou pinça para ampliar. Enquadrar mostra todos os talentos. A prévia só afeta o combate após confirmar.')||''}${selected?'<button type="button" data-talent-details>Detalhes</button>':''}</span><div><button type="button" data-tree-zoom="out" aria-label="Diminuir zoom">−</button><output data-tree-scale>100%</output><button type="button" data-tree-zoom="in" aria-label="Aumentar zoom">+</button><button type="button" data-tree-zoom="fit">Enquadrar</button></div></div>
      <div class="constellation-viewport" data-tree-class="${game.classId}" tabindex="0" aria-label="Árvore interativa. Arraste, use zoom ou navegue nos talentos com Tab."><div class="talent-sea" aria-hidden="true"></div><div class="constellation-canvas" style="width:${WIDTH}px;height:${HEIGHT}px"><div class="talent-special-band talent-special-final" aria-hidden="true"><b>Especial final · Escolha 1</b></div><div class="talent-special-band talent-special-mid" aria-hidden="true"><b>Especial intermediário · Escolha 1</b></div><div class="talent-branch-legend" aria-hidden="true">${tree.branches.map(b=>`<span>${E(b.name)}</span>`).join('')}</div><div class="talent-tier-labels" aria-hidden="true">${['I','II','III','IV','V'].map((tier,i)=>`<span data-talent-tier="${i}">Tier ${tier}</span>`).join('')}</div><canvas class="talent-tree-surface" width="${WIDTH}" height="${HEIGHT}" aria-hidden="true"></canvas><div class="constellation-root" style="left:${positions.root.x}px;top:${positions.root.y}px"><strong>Tronco central</strong><small>Fundação inata · Nível 1</small></div>${all.map(n=>button(n,'common')).join('')}${tree.keystones.map(n=>button(n,'mid')).join('')}${tree.ultimates.map(n=>button(n,'final')).join('')}</div></div></section>
      <aside class="talent-inspector">${selected?'<button type="button" data-talent-return>← Voltar à árvore</button>':''}${inspectorHTML(model,E,message)}<p class="talent-message" role="status">${E(message||(pending>0?'Confirme a prévia para aplicar os bônus.':''))}</p>${game.classId==='healer'?'<small class="talent-solo-note">Efeitos de grupo aguardam aliados reais.</small>':''}</aside></div>
      <footer class="talent-actions"><span>${T.spent(saved)} PT confirmados · ${pending} por confirmar</span><button type="button" class="dialog-button secondary" data-talent-cancel>Descartar prévia</button><button type="button" class="dialog-button" data-talent-confirm ${pending<=0?'disabled':''}>✓ Confirmar talentos</button><button type="button" class="talent-reset" data-talent-reset ${!canReset||T.spent(saved)===0?'disabled':''}>Redefinir no porto</button></footer></section>`;
  }

  function mount(body){
    detach();const vp=body.querySelector('.constellation-viewport');if(!vp)return;
    const heading=body.querySelector('.talent-heading'),header=body.closest('.dialog')?.querySelector('.dialog-header');if(heading&&header)header.insertBefore(heading,header.querySelector('#closePanel'));const canvas=vp.querySelector('.constellation-canvas'),id=vp.dataset.treeClass,w=vp.clientWidth||views.get(id)?.w||1,h=vp.clientHeight||views.get(id)?.h||1;
    const detailButton=body.querySelector('[data-talent-details]');
    const returnButton=body.querySelector('[data-talent-return]');
    if(detailButton&&returnButton){
      const shell=vp.closest('.talent-hd-window');
      returnButton.onclick=()=>{
        shell.classList.add('show-tree');
        vp.querySelector('.is-selected')?.focus({preventScroll:true});
      };
      detailButton.onclick=()=>{
        shell.classList.remove('show-tree');
        returnButton.focus({preventScroll:true});
      };
      if(matchMedia('(max-width:760px)').matches)returnButton.focus({preventScroll:true});
    }
    const surface=canvas.querySelector('.talent-tree-surface'),config=renderedConfig;
    const arrange=()=>{
      const previous=views.get(id),frame=presentation(vp.clientWidth||previous?.w||w,vp.clientHeight||previous?.h||h),positions=layout(root.MareTalents.getTree(id),frame);
      Object.assign(config,frame);config.root=positions.root;config.layoutRevision=(config.layoutRevision||0)+1;
      config.nodes.forEach(n=>Object.assign(n,positions[n.id]));
      config.edges.forEach(e=>{e.a=positions[e.from];e.b=positions[e.to];});
      canvas.style.width=frame.width+'px';canvas.style.height=frame.height+'px';canvas.dataset.labelLines=frame.labelLines;
      for(const node of canvas.querySelectorAll('[data-talent-select]')){const p=positions[node.dataset.talentSelect];node.style.left=p.x+'px';node.style.top=p.y+'px';node.dataset.nodeX=p.x;node.dataset.nodeY=p.y;node.dataset.labelLines=node.classList.contains('talent-node')?frame.labelLines:frame.specialLabelLines;}
      const central=canvas.querySelector('.constellation-root');central.style.left=config.root.x+'px';central.style.top=config.root.y+'px';
      for(const name of ['final','mid']){const band=canvas.querySelector('.talent-special-'+name);Object.assign(band.style,{left:frame.gutter+'px',width:(frame.width-frame.gutter-frame.right)+'px',top:frame[name].top+'px',height:frame[name].height+'px'});}
      Object.assign(canvas.querySelector('.talent-branch-legend').style,{left:frame.gutter+'px',width:(frame.width-frame.gutter-frame.right)+'px',top:frame.legendTop+'px',height:frame.legendHeight+'px'});
      const tiers=canvas.querySelector('.talent-tier-labels');tiers.style.width=(frame.gutter-frame.smallGap)+'px';
      tiers.querySelectorAll('[data-talent-tier]').forEach(tier=>tier.style.top=frame.common[Number(tier.dataset.talentTier)]+'px');
      const vars={
        'icon-size':frame.iconSize,'label-width':frame.labelWidth,'label-size':frame.labelFont,'label-line':frame.labelLine,
        'label-top':frame.iconSize/2+frame.labelOffset,'root-label-top':frame.iconSize/2+frame.rootLabelOffset,
        'root-label-width':frame.rootLabelWidth,'root-label-size':frame.rootFont,'legend-size':frame.legendFont,
        'caption-size':frame.captionFont,'tier-size':frame.tierFont,'small-gap':frame.smallGap
      };
      for(const [name,value] of Object.entries(vars))canvas.style.setProperty('--talent-'+name,value+'px');
    };
    arrange();
    let alive=true;const paintMedallions=()=>{if(!alive)return;for(const target of body.querySelectorAll('canvas[data-talent-medallion]')){const img=getImage(target.dataset.talentMedallion,paintMedallions);if(!img)continue;const c=target.getContext('2d'),b=img.talentBounds||{x:0,y:0,w:img.naturalWidth,h:img.naturalHeight},fit=Math.min(target.width,target.height)-16,k=fit/Math.max(b.w,b.h),w=b.w*k,h=b.h*k;c.clearRect(0,0,target.width,target.height);c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';c.drawImage(img,b.x,b.y,b.w,b.h,(target.width-w)/2,(target.height-h)/2,w,h);}};paintMedallions();const repaint=()=>{if(!alive||!surface.isConnected)return;const ctx=surface.getContext('2d');ctx.clearRect(0,0,config.width,config.height);renderTalentTree(ctx,config,0,0,repaint);surface.dataset.litEdges=config.edges.filter(e=>e.active).length;surface.dataset.edgeCount=config.edges.length;surface.dataset.iconsReady=config.nodes.every(n=>images.get(n.icon)?.ready);};repaint();
    let view=views.get(id);if(!view){view=overview(w,h,config);views.set(id,view);}else if(view.anchor==='fit'){Object.assign(view,overview(w,h,config));}else{view.x+=(w-view.w)/2;view.y+=(h-view.h)/2;view.w=w;view.h=h;}
    if(view.anchor!=='fit')view.s=clampZoom(view.s);
    let density=0,paintedRevision=0;const bound=()=>{const cw=config.width*view.s,ch=config.height*view.s,vw=vp.clientWidth,vh=vp.clientHeight;view.x=cw<=vw?(vw-cw)/2:Math.max(vw-cw,Math.min(0,view.x));view.y=ch<=vh?(vh-ch)/2:Math.max(vh-ch,Math.min(0,view.y));};const paint=()=>{bound();const next=Math.min(3,(window.devicePixelRatio||1)*Math.max(1,view.s));if(next!==density||surface.width!==Math.round(config.width*next)||surface.height!==Math.round(config.height*next)){density=next;surface.width=Math.round(config.width*density);surface.height=Math.round(config.height*density);surface.getContext('2d').setTransform(density,0,0,density,0,0);repaint();}canvas.style.setProperty('--talent-view-scale',view.s);if(config.visualScale!==view.s||paintedRevision!==config.layoutRevision){config.visualScale=view.s;paintedRevision=config.layoutRevision;repaint();}canvas.style.transform=`translate(${view.x}px,${view.y}px) scale(${view.s})`;const label=body.querySelector('[data-tree-scale]');if(label)label.textContent=Math.round(view.s*100)+'%';const out=body.querySelector('[data-tree-zoom=out]'),inside=body.querySelector('[data-tree-zoom=in]');if(out)out.disabled=view.s<=MIN_ZOOM;if(inside)inside.disabled=view.s>=MAX_ZOOM;};
    const zoom=(s,cx=vp.clientWidth/2,cy=vp.clientHeight/2)=>{view.anchor=null;s=clampZoom(s);const ratio=s/view.s;view.x=cx-(cx-view.x)*ratio;view.y=cy-(cy-view.y)*ratio;view.s=s;paint();};
    body.querySelectorAll('[data-tree-zoom]').forEach(b=>b.onclick=()=>{const a=b.dataset.treeZoom;if(a==='actual'){zoom(1);}else if(a==='fit'){Object.assign(view,overview(vp.clientWidth,vp.clientHeight,config));paint();}else if(a==='root'){view.anchor='root';view.s=clampZoom(Math.min(.75,vp.clientWidth/config.width*.96));view.x=vp.clientWidth/2-config.width/2*view.s;view.y=vp.clientHeight-config.height*view.s;paint();}else zoom(view.s*(a==='in'?1.2:1/1.2));});
    vp.addEventListener('wheel',e=>{e.preventDefault();const r=vp.getBoundingClientRect();zoom(view.s*(e.deltaY<0?1.12:1/1.12),e.clientX-r.left,e.clientY-r.top);},{passive:false});
    const pointers=new Map();let prior=null,pinch=0,dragged=false;
    vp.addEventListener('pointerdown',e=>{if(e.button&&e.pointerType==='mouse')return;pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});prior={x:e.clientX,y:e.clientY};dragged=false;if(!e.target.closest('button')||pointers.size>1)vp.setPointerCapture(e.pointerId);if(pointers.size===2){const [a,b]=[...pointers.values()];pinch=Math.hypot(a.x-b.x,a.y-b.y);}});
    vp.addEventListener('pointermove',e=>{if(!pointers.has(e.pointerId))return;pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});if(pointers.size===2){const [a,b]=[...pointers.values()],next=Math.hypot(a.x-b.x,a.y-b.y),r=vp.getBoundingClientRect();if(pinch)zoom(view.s*next/pinch,(a.x+b.x)/2-r.left,(a.y+b.y)/2-r.top);pinch=next;dragged=true;}else if(prior){const dx=e.clientX-prior.x,dy=e.clientY-prior.y;if(dragged||Math.abs(dx)+Math.abs(dy)>3){dragged=true;view.anchor=null;view.x+=dx;view.y+=dy;prior={x:e.clientX,y:e.clientY};paint();}}});
    const end=e=>{pointers.delete(e.pointerId);prior=null;pinch=0;};vp.addEventListener('pointerup',end);vp.addEventListener('pointercancel',end);
    vp.addEventListener('click',e=>{if(dragged&&e.detail){e.preventDefault();e.stopPropagation();}},{capture:true});
    vp.addEventListener('click',e=>{if(e.target.closest('[data-talent-select]')||dragged)return;const r=vp.getBoundingClientRect(),node=hitTest(config,(e.clientX-r.left-view.x)/view.s,(e.clientY-r.top-view.y)/view.s);if(node)vp.querySelector('[data-talent-select="'+node.id+'"]')?.dispatchEvent(new MouseEvent('click',{bubbles:true,shiftKey:e.shiftKey}));});
    const revealFocused=n=>{if(!n||!vp.contains(n))return;const x=Number(n.dataset.nodeX)*view.s+view.x,y=Number(n.dataset.nodeY)*view.s+view.y;const marginX=Math.max(config.iconSize,config.labelWidth)/2*view.s+2,marginY=config.iconSize/2*view.s+2,label=(config.labelOffset+Number(n.dataset.labelLines)*config.labelLine)*view.s+2;if(x<marginX||x>vp.clientWidth-marginX||y<marginY||y>vp.clientHeight-label){view.anchor=null;view.x=vp.clientWidth/2-Number(n.dataset.nodeX)*view.s;view.y=vp.clientHeight/2-Number(n.dataset.nodeY)*view.s;paint();}};vp.addEventListener('focusin',e=>revealFocused(e.target.closest('[data-node-x]')));
    vp.addEventListener('keydown',e=>{if(e.target!==vp)return;if(['+','-','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();if(e.key==='+')zoom(view.s*1.2);else if(e.key==='-')zoom(view.s/1.2);else{view.x+=e.key==='ArrowLeft'?40:e.key==='ArrowRight'?-40:0;view.y+=e.key==='ArrowUp'?40:e.key==='ArrowDown'?-40:0;paint();}}});paint();
    const observer=new ResizeObserver(()=>{if(!vp.isConnected){observer.disconnect();return;}const nw=vp.clientWidth,nh=vp.clientHeight;if(!nw||!nh)return;const cx=(view.w/2-view.x)/view.s/config.width,cy=(view.h/2-view.y)/view.s/config.height;arrange();if(view.anchor==='fit'){Object.assign(view,overview(nw,nh,config));}else if(view.anchor==='root'){view.x=(nw-config.width*view.s)/2;view.y=nh-config.height*view.s;}else{view.x=nw/2-cx*config.width*view.s;view.y=nh/2-cy*config.height*view.s;}view.w=nw;view.h=nh;paint();revealFocused(document.activeElement?.closest('[data-node-x]'));});observer.observe(vp);detach=()=>{alive=false;heading?.remove();observer.disconnect();for(const entry of images.values()){entry.callbacks.delete(repaint);entry.callbacks.delete(paintMedallions);}};
  }
  const number=n=>Number(n).toLocaleString('pt-BR');
  function renderAchievements(options){return root.MareAchievementUI.render(options);}
  function refreshAchievements(body,game,message){root.MareAchievementUI.refresh(body,game,message);}
  const api={WIDTH,HEIGHT,detailsFor,bonusText,ICON_SIZE,MIN_ZOOM,MAX_ZOOM,clampZoom,overview,presentation,unmount:()=>detach(),render,mount,layout,TALENT_TREE_CONFIG,configFor,renderTalentTree,hitTest,renderAchievements,refreshAchievements};
  root.MareTalentUI=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
