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
  if(reward?.berry>0)rows.push(['assets/ui/boss-dungeons/berry-reward.webp',reward.berry+' Berry','Berry']);
  if(reward?.xp>0)rows.push(['assets/ui/boss-dungeons/xp-reward.webp',reward.xp+' XP','XP do personagem']);
  for(const item of S.rewardEntries(reward)){
   const fruit=S.fragments.find(f=>f.materialId===item.materialId);
   const weapon=[root.MareForge?.weaponFragment,root.MareForge?.legendaryWeaponFragment].find(f=>f?.materialId===item.materialId&&item.materialId);
   const sword=root.MareSwordCompendium?.completeDefinitions.find(def=>def.id===item.itemId);
   const binding=item.boundToCharacter?'Vinculado ao personagem':'Negociável';
   if(fruit||weapon){const def=fruit||weapon,id=fruit?{E:103,D:104,C:105,B:106,A:107,S:108}[fruit.rank]:weapon.id==='legendary_weapon_fragment'?229:185;rows.push([root.MareItemArt?.path({id})||def.icon_path,item.quantity+' × '+def.name,binding]);}
   else if(item.itemId===S.epicBox.id)rows.push([root.MareItemArt?.path({id:188})||S.epicBox.icon_path,S.epicBox.name,'Potencial '+S.epicBoxPotential+'% · '+(item.boundToCharacter?'Vinculada ao personagem':binding)]);
   else if(item.itemId==='will-book')rows.push([root.MareItemArt?.path({id:61})||'assets/ui/items-hd/book.png','Livro da Vontade','Despertar do Haki · '+binding]);
   else if(sword||item.swordRank)rows.push([sword?(root.MareItemArt?.path('compendium-'+sword.swordId)||sword.icon_path):'assets/ui/boss-dungeons/crossed-swords.webp',sword?.name??'Espada completa aleatória','Compêndio · Rank '+(sword?.rank??item.swordRank)+' · '+binding]);
  }
  const rewardHTML=!reward?'<p>Recompensas em definição. A vitória será preservada até a configuração da recompensa.</p>':'<div>'+rows.map(([icon,title,note])=>'<article><img src="'+e(icon)+'" width="128" height="128" alt=""><div><strong>'+e(title)+'</strong><span>'+e(note)+'</span></div></article>').join('')+'</div>';
  const states=S.catalog.map(b=>({boss:b,state:S.status(game,b.id)}));
  const completed=states.filter(entry=>entry.state==='claimed').length;
  const summary=completed+'/'+S.catalog.length+' concluídas';
  const cards=states.map(({boss:b,state:st})=>'<button type="button" class="boss-dungeon-card state-'+st+'" data-dungeon-select="'+b.id+'" aria-pressed="'+(b.id===d.id)+'" aria-label="Selecionar '+e(b.name)+' · Nível '+b.level+' · '+labels[st]+'"><img src="'+illustrations[b.id]+'" loading="lazy" alt="" width="1536" height="1024"><span class="dungeon-card-copy"><strong>'+e(b.name)+'</strong><em>'+labels[st]+'</em></span><b class="dungeon-level-badge">Nv. '+b.level+'</b></button>').join('');
  const options=states.map(({boss:b,state:st})=>'<option value="'+b.id+'"'+(b.id===d.id?' selected':'')+'>'+e(b.name)+' · Nv. '+b.level+' · '+labels[st]+'</option>').join('');
  const stateMessage=state==='locked'?'Requer nível '+d.level+'. Seu nível: '+game.level+'.':state==='claimed'?(r?.mailId?(r.mailClaimedAt?'Concluída. Anexos resgatados.':'Concluída. Itens enviados ao Correio.'):'Concluída. A recompensa já foi recebida.'):state==='pending'?(reward?'Vitória preservada. Aproxime-se do baú dentro da arena para receber.':'Vitória preservada. Recompensas em definição.'):'';
  return '<section class="boss-dungeon-layout boss-dungeon-layout--compact">'+
   '<aside class="dungeon-roster"><header class="dungeon-roster-heading"><h3 class="adv-list-title">Chefes</h3><span class="dungeon-roster-count">'+summary+'</span></header><div class="boss-dungeon-list" aria-label="Masmorras disponíveis">'+cards+'</div></aside>'+
   '<div class="dungeon-picker"><label for="dungeonBossPicker">Escolha o chefe <span class="dungeon-roster-count">'+summary+'</span></label><select id="dungeonBossPicker" data-dungeon-picker>'+options+'</select></div>'+
   '<article class="boss-dungeon-details" data-dungeon-detail="'+d.id+'"><div class="dungeon-hero-art"><img class="dungeon-selected-portrait" data-dungeon-portrait="'+d.id+'" src="'+illustrations[d.id]+'" width="1536" height="1024" alt="'+e(d.name)+'"><div class="dungeon-hero-shade"></div><header><small>CONFRONTO ÚNICO</small><h2>'+e(d.name)+'</h2><p><img class="dungeon-inline-icon" src="assets/ui/boss-dungeons/crossed-swords.webp" alt=""> '+e(places[d.id])+'</p></header><span class="dungeon-recommended">Requer nível<strong>'+d.level+'</strong></span></div>'+
   '<div class="dungeon-detail-content"><div class="dungeon-information"><section class="dungeon-rewards"><h3>ITENS DA RECOMPENSA</h3>'+rewardHTML+'</section><p class="dungeon-description dungeon-chest-note">Recolha a recompensa no baú da arena após vencer o chefe.</p><details class="dungeon-rules"><summary>Regras do confronto</summary><p class="dungeon-description">'+descriptions[d.id]+'</p><p class="dungeon-description">Se cair ou sair antes da vitória, você poderá tentar novamente.</p></details></div>'+
   '<footer class="dungeon-entry-footer"><div class="dungeon-entry-summary dungeon-state"><span>'+labels[state]+'</span><span>Seu nível: '+e(game.level)+'</span></div>'+(stateMessage?'<p class="dungeon-state" role="status">'+stateMessage+'</p>':'')+'<button type="button" class="dungeon-enter" data-dungeon-enter="'+d.id+'" '+(disabled?'disabled':'')+'>'+(active===d.id?'VOLTAR À ARENA':state==='pending'?(reward?'RECUPERAR RECOMPENSA NO MAPA':'VOLTAR À ARENA'):state==='claimed'?'CONCLUÍDA':'ENTRAR NA MASMORRA')+'</button></footer></div></article></section>';
 }
 function reveal(record,fruit){return '<section class="dungeon-reveal"><small>AKUMA FORMADA</small><img src="'+e(root.MareItemArt?.path(null,{fruitId:fruit.id})||fruit.icon_path)+'" alt="'+e(fruit.name)+'"><h2>'+e(fruit.name)+'</h2><strong>Rank '+e(record.rank)+'</strong><p>'+(record.boundToCharacter?'Vinculada a este personagem':'Negociável')+'</p><p>A fruta foi adicionada à mochila.</p><button type="button" data-akuma-reveal-continue="'+e(record.itemId)+'">CONTINUAR</button></section>';}
 root.MareBossDungeonUI={render,reveal,illustrations};
})(globalThis);
