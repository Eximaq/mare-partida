'use strict';
((root)=>{
 const e=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const labels={locked:'Nível insuficiente',available:'Disponível',running:'Tentar novamente',pending:'Vitória · Baú pendente',claimed:'Concluída'};
 const illustratedBosses=new Set(['rob-lucci','gecko-moria','kuma','kizaru','hancock','magellan','ace','aokiji','akainu']);
 const illustrations=Object.fromEntries(root.MareBossDungeons.catalog.map(d=>[
  d.id,illustratedBosses.has(d.id)?'assets/ui/boss-dungeons/portraits/'+d.id+'-hd.webp':d.portrait
 ]));
 const places=Object.fromEntries(root.MareBossDungeons.catalog.map(d=>[d.id,d.location]));
 const descriptions=Object.fromEntries(root.MareBossDungeons.catalog.map(d=>[d.id,'Enfrente '+d.name+' em um confronto único na arena. A vitória fica registrada para este personagem.']));
 function render(game,selected,xpNeeded,monsterName,active=null){
  const S=root.MareBossDungeons,d=S.byId[selected]||S.catalog[0],state=S.status(game,d.id),r=game.bossDungeons.records[d.id],reward=r?.reward||S.reward(game,d.id,xpNeeded),disabled=state==='locked'||state==='claimed';
  const rows=[];
  if(reward?.berry>0)rows.push(['assets/ui/boss-dungeons/berry-reward.png',reward.berry+' Berry','Berry']);
  if(reward?.xp>0)rows.push(['assets/ui/boss-dungeons/xp-reward.png',reward.xp+' XP','XP do personagem']);
  for(const item of S.rewardEntries(reward)){
   const fruit=S.fragments.find(f=>f.materialId===item.materialId);
   const weapon=[root.MareForge?.weaponFragment,root.MareForge?.legendaryWeaponFragment].find(f=>f?.materialId===item.materialId&&item.materialId);
   const sword=root.MareSwordCompendium?.completeDefinitions.find(def=>def.id===item.itemId);
   const binding=item.boundToCharacter?'Vinculado ao personagem':'Negociável';
   if(fruit||weapon){const def=fruit||weapon;rows.push([def.icon_path,item.quantity+' × '+def.name,binding]);}
   else if(item.itemId===S.epicBox.id)rows.push([S.epicBox.icon_path,S.epicBox.name,'Potencial '+S.epicBoxPotential+'% · '+(item.boundToCharacter?'Vinculada ao personagem':binding)]);
   else if(item.itemId==='will-book')rows.push(['assets/ui/items-hd/book.png','Livro da Vontade','Despertar do Haki · '+binding]);
   else if(sword||item.swordRank)rows.push([sword?.icon_path??'assets/ui/boss-dungeons/crossed-swords.png',sword?.name??'Espada completa aleatória','Compêndio · Rank '+(sword?.rank??item.swordRank)+' · '+binding]);
  }
  const rewardHTML=!reward?'<p>Recompensas em definição. A vitória será preservada até a configuração da recompensa.</p>':'<div>'+rows.map(([icon,title,note])=>'<article><img src="'+e(icon)+'" width="128" height="128" alt=""><div><strong>'+e(title)+'</strong><span>'+e(note)+'</span></div></article>').join('')+'</div>';
  const cards=S.catalog.map(b=>{const st=S.status(game,b.id);return '<button type="button" class="boss-dungeon-card state-'+st+'" data-dungeon-select="'+b.id+'" aria-pressed="'+(b.id===d.id)+'" aria-label="Selecionar '+b.name+' · Nível '+b.level+' · '+labels[st]+'"><img src="'+illustrations[b.id]+'" loading="lazy" alt="" width="1536" height="1024"><span class="dungeon-card-shade"></span><span class="dungeon-card-symbol" aria-hidden="true">'+(st==='claimed'?'✓':st==='locked'?'🔒':'<img src="assets/ui/boss-dungeons/crossed-swords.png" alt="">')+'</span><span class="dungeon-card-copy"><strong>'+b.name+'</strong><small>'+places[b.id]+'</small><em>'+labels[st]+(st==='locked'?' · Requer nível '+b.level:'')+'</em></span><b class="dungeon-level-badge">Nv. '+b.level+'</b></button>';}).join('');
  return '<section class="boss-dungeon-layout"><div class="boss-dungeon-list" aria-label="Masmorras disponíveis"><h3 class="adv-list-title">Chefes</h3>'+cards+'<aside class="dungeon-list-note"><img src="assets/ui/boss-dungeons/reward-chest.png" alt=""><div><strong>Conclusão única</strong><p>Recolha a recompensa no baú da arena após vencer o chefe.</p></div></aside></div><article class="boss-dungeon-details" data-dungeon-detail="'+d.id+'"><div class="dungeon-hero-art"><img class="dungeon-selected-portrait" data-dungeon-portrait="'+d.id+'" src="'+illustrations[d.id]+'" width="1536" height="1024" alt="'+d.name+'"><div class="dungeon-hero-shade"></div><header><small>CONFRONTO ÚNICO</small><h2>'+d.name+'</h2><p><img class="dungeon-inline-icon" src="assets/ui/boss-dungeons/crossed-swords.png" alt=""> '+places[d.id]+'</p></header><span class="dungeon-recommended">Nível recomendado<strong>'+d.level+'</strong></span></div><div class="dungeon-detail-content"><p class="dungeon-description">'+descriptions[d.id]+'</p><section class="dungeon-rewards"><h3>ITENS DA RECOMPENSA</h3>'+rewardHTML+'</section><p class="dungeon-state" role="status">'+(state==='locked'?'Requer nível '+d.level+'. Seu nível: '+game.level+'.':state==='claimed'?(r?.mailId?(r.mailClaimedAt?'Concluída. Anexos resgatados.':'Concluída. Itens enviados ao Correio.'):'Concluída. A recompensa já foi recebida.'):state==='pending'?(reward?'Vitória preservada. Aproxime-se do baú dentro da arena para receber.':'Vitória preservada. Recompensas em definição.'):'Se cair ou sair antes da vitória, você poderá tentar novamente.')+'</p><button type="button" class="dungeon-enter" data-dungeon-enter="'+d.id+'" '+(disabled?'disabled':'')+'>'+(active===d.id?'VOLTAR À ARENA':state==='pending'?(reward?'RECUPERAR RECOMPENSA NO MAPA':'VOLTAR À ARENA'):state==='claimed'?'CONCLUÍDA':'ENTRAR NA MASMORRA')+'</button></div></article></section>';
 }
 function reveal(record,fruit){return '<section class="dungeon-reveal"><small>AKUMA FORMADA</small><img src="'+e(fruit.icon_path)+'" alt="'+e(fruit.name)+'"><h2>'+e(fruit.name)+'</h2><strong>Rank '+e(record.rank)+'</strong><p>'+(record.boundToCharacter?'Vinculada a este personagem':'Negociável')+'</p><p>A fruta foi adicionada à mochila.</p><button type="button" data-akuma-reveal-continue="'+e(record.itemId)+'">CONTINUAR</button></section>';}
 root.MareBossDungeonUI={render,reveal,illustrations};
})(globalThis);
