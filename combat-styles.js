'use strict';
// Descriptive copy only. No player reference, combat handlers or saved progression.
((root)=>{
// Each row defines a named branch, a trigger and four successive effects.
const styles=[
 ['sword','santoryu','Santoryu','Encadeie cortes e espalhe críticos entre alvos próximos.',[
  ['Três gumes','Após dois ataques básicos no mesmo alvo','ritmo golpe critico eco'],
  ['Vendaval','Ao atingir dois inimigos','area passo folego arco'],
  ['Contraguarda','Após um acerto crítico','guarda vida mira riposta']]],
 ['sword','oden','Nitoryu de Oden','Concentre a força de duas lâminas contra defesas altas.',[
  ['Duplo fio','Ao usar uma habilidade contra um alvo isolado','golpe furar impacto pesado'],
  ['Postura firme','Ao passar 2 s sem se mover','guarda vigor mira ruptura'],
  ['Duelo','Ao atingir o mesmo adversário três vezes','foco critico folego final']]],
 ['sword','raposa','Fogo de Raposa','Mantenha a queimadura e aproveite o calor dos cortes.',[
  ['Brasa','Ao acertar uma habilidade de classe','chama foco furar incendio'],
  ['Cauda','Ao cortar um alvo em chamas','passo ritmo area arco'],
  ['Cinzas','Quando uma queimadura termina','vigor guarda energia barreira']]],
 ['brawler','perna','Perna Negra','Combine chutes rápidos com avanços e recuos.',[
  ['Ginga','Depois de se mover','passo ritmo mira eco'],
  ['Rajada','Após três ataques básicos','golpe critico foco pesado'],
  ['Pivô','Quando uma habilidade acerta','esquiva vigor folego riposta']]],
 ['brawler','karate','Karatê Homem-Peixe','Resista ao choque e desacelere grupos a curta distância.',[
  ['Correnteza','Ao acertar dois inimigos','area lento impacto onda'],
  ['Recife','Ao receber um ataque corpo a corpo','guarda vigor tenaz barreira'],
  ['Arrebentação','Ao atingir um inimigo lento','foco golpe furar ruptura']]],
 ['brawler','ryu','Ryusoken','Rompa a defesa com golpes precisos e concentrados.',[
  ['Garra','Quando o primeiro golpe de uma sequência acerta','mira furar golpe pesado'],
  ['Fissura','Ao acertar uma habilidade em um chefe ou jogador','impacto foco critico ruptura'],
  ['Raiz','Após receber dano direto','tenaz guarda energia riposta']]],
 ['gunner','usopp','Táticas do Usopp','Premie a distância com disparos precisos e críticos.',[
  ['Mira longa','Ao atacar além de metade do alcance','mira alcance critico final'],
  ['Estilingue','Após dois tiros no mesmo alvo','ritmo foco golpe eco'],
  ['Camuflagem','Depois de 3 s sem sofrer dano','esquiva passo energia barreira']]],
 ['gunner','rope','Rope Action','Prepare laços e detenha perseguidores.',[
  ['Laçada','Ao atingir um alvo que se aproxima','lento alcance mira prender'],
  ['Armadilha','Ao atingir um inimigo lento','foco area critico arco'],
  ['Retirada','Ao receber um golpe de perto','passo esquiva folego barreira']]],
 ['gunner','artilharia','Artilharia de Franky','Alterne rajadas com explosões contra grupos.',[
  ['Bombarda','Ao acertar uma habilidade','area impacto furar arco'],
  ['Salva','Depois de três disparos','ritmo energia mira eco'],
  ['Recuo','Ao atingir mais de um alvo','guarda passo vigor onda']]],
 ['rogue','roku','Rokushiki','Use mobilidade e esquiva para abrir brechas precisas.',[
  ['Soru','Após mudar de alvo','passo ritmo mira eco'],
  ['Kami-e','Depois de esquivar','esquiva guarda folego riposta'],
  ['Shigan','Ao atingir um alvo isolado','mira furar critico final']]],
 ['rogue','ninja','Ninjutsu','Ataque da espreita e explore brechas em alvos feridos.',[
  ['Espreita','Após 3 s sem atacar ou receber dano','passo mira golpe emboscada'],
  ['Névoa','Ao sofrer um crítico','esquiva tenaz lento barreira'],
  ['Oportunidade','Quando o alvo tem menos de 40% de vida','foco furar ritmo final']]],
 ['rogue','electro','Electro','Acumule descargas rápidas e freie a reação do alvo.',[
  ['Faísca','Depois do terceiro golpe consecutivo','ritmo raio mira choque'],
  ['Circuito','Ao atingir um inimigo eletrizado','area foco critico arco'],
  ['Estática','Ao receber dano de curta distância','esquiva passo lento paralisar']]],
 ['cyborg','franky','Táticas de Franky','Converta energia disponível em potência mecânica.',[
  ['Reator','Ao usar uma habilidade acima de 60% de energia','golpe foco furar pesado'],
  ['Dínamo','Quando a energia cai abaixo de 40%','energia custo ritmo reserva'],
  ['Carcaça','Ao receber dano com mais de 50% de energia','guarda vigor tenaz barreira']]],
 ['cyborg','tekkai','Tekkai','Sustente a linha de frente e ampare o grupo.',[
  ['Aço','Depois de permanecer parado por 2 s','guarda vigor tenaz barreira'],
  ['Bastião','Ao usar a segunda habilidade','escudo amparo firme abrigo'],
  ['Rebote','Ao receber dano de um atacante próximo','foco impacto lento riposta']]],
 ['cyborg','hassho','Hasshoken','Devolva impactos em ondas que rompem a defesa.',[
  ['Vibração','Ao sofrer um ataque direto','guarda golpe energia riposta'],
  ['Tremor','Quando uma habilidade acerta dois alvos','area lento impacto onda'],
  ['Fratura','Ao atingir um alvo com armadura','furar mira foco ruptura']]],
 ['strategist','clima','Arte do Tempo','Controle a área com tempestades e dano elemental.',[
  ['Trovoada','Ao acertar uma habilidade elemental','elemento raio critico choque'],
  ['Frente fria','Ao atingir um grupo','alcance lento area onda'],
  ['Olho do ciclone','Ao lançar uma habilidade sem se mover','guarda custo energia barreira']]],
 ['strategist','merman','Merman Combat','Projete ondas amplas contra inimigos distantes.',[
  ['Mar aberto','Ao atacar além de metade do alcance','alcance mira elemento pesado'],
  ['Ressaca','Ao atingir dois inimigos','area lento foco onda'],
  ['Espuma','Ao receber dano de perto','passo energia tenaz barreira']]],
 ['strategist','jujutsu','Jujutsu Homem-Peixe','Redirecione fluxos e amplifique a próxima técnica.',[
  ['Vórtice','Ao lançar a primeira habilidade','lento area alcance prender'],
  ['Refluxo','Ao atingir um inimigo sob controle','elemento foco magia ruptura'],
  ['Canal','Ao alternar habilidades de classe','energia custo guarda reserva']]],
 ['healer','newkama','Newkama Kenpo','Fortaleça aliados e recupere quem está em perigo.',[
  ['Inspiração','Ao conceder Bênção do Farol','brio marcha vigorGrupo uniao'],
  ['Socorro','Ao curar um aliado abaixo de 50% de vida','cura regen amparo resgate'],
  ['Ânimo','Ao restaurar vida de outro membro da party','energia custo firme reserva']]],
 ['healer','coral','Coral Bubbly','Absorva impactos com bolhas de proteção coletiva.',[
  ['Pérola','Ao usar Maré Restauradora','escudo firme cura abrigo'],
  ['Colônia','Quando um aliado próximo sofre um crítico','amparo vigorGrupo regen resgate'],
  ['Bolha','Quando uma barreira se rompe','marcha energia tenaz purificar']]],
 ['healer','brisa','Arte do Tempo','Espalhe regeneração e dissipe efeitos negativos.',[
  ['Garoa','Ao curar um membro da party','regen cura vigorGrupo chuva'],
  ['Brisa','Quando um aliado próximo sofre lentidão','marcha firme energia purificar'],
  ['Sol nascente','Ao usar Bênção do Farol','brio amparo custo uniao']]]
];
// Linear ranks. The last line of each branch is an exclusive mastery.
const effects={
 ritmo:['Cadência','velocidade de ataque',.5,'wind'],
 golpe:['Força','dano do próximo ataque básico',1,'slash'],
 critico:['Precisão fatal','dano do próximo crítico',1.5,'star'],
 area:['Expansão','dano em alvos secundários',1,'burst'],
 passo:['Impulso','velocidade de movimento',1,'wind'],
 folego:['Fôlego','regeneração de energia',2,'orb'],
 guarda:['Guarda','defesa física',1.5,'shield'],
 vida:['Pulso','regeneração natural de vida',2,'heart'],
 mira:['Pontaria','precisão relativa',.4,'eye'],
 furar:['Perfuração','da defesa física ignorada no próximo golpe',.8,'pierce'],
 impacto:['Pressão','dano da próxima habilidade',1,'burst'],
 vigor:['Resistência','cura recebida',1,'heart'],
 foco:['Disciplina','dano contra o alvo atual',.6,'eye'],
 chama:['Ignição','do ataque em queimadura ao longo de 3 s',3,'fire'],
 energia:['Recarga','regeneração de energia',1.5,'bolt'],
 esquiva:['Reflexo','esquiva relativa',1,'wind'],
 lento:['Arrasto','de lentidão por 2 s',2,'chain'],
 tenaz:['Tenacidade','resistência a controle',2,'shield'],
 alcance:['Extensão','alcance da próxima técnica',1,'pierce'],
 raio:['Carga','do ataque em dano elétrico por 2 s',3,'bolt'],
 custo:['Economia','de desconto na próxima habilidade',1.5,'orb'],
 elemento:['Afinidade','dano elemental',.8,'fire'],
 magia:['Refração','da defesa mágica ignorada no próximo golpe',1,'star'],
 escudo:['Revestimento','da vida máxima do aliado em escudo',.7,'shield'],
 amparo:['Amparo','defesa dos aliados próximos',1.2,'shield'],
 firme:['Firmeza','resistência a controle da party',1.5,'chain'],
 brio:['Coragem','ataque dos aliados próximos',.6,'slash'],
 marcha:['Marcha','velocidade de movimento dos aliados',1,'wind'],
 vigorGrupo:['Vitalidade','cura recebida pela party',1,'heart'],
 cura:['Alento','potência da próxima cura direta',1.2,'heart'],
 regen:['Renovação','da potência de cura em regeneração por 3 s',4,'orb'],
 eco:['Eco','do ataque em um golpe adicional',9,'slash'],
 arco:['Estilhaços','do ataque em até dois alvos próximos',6,'burst'],
 riposta:['Resposta','do ataque em contra-ataque',10,'pierce'],
 pesado:['Concentração','dano da próxima técnica em alvo único',4,'star'],
 ruptura:['Ruptura','da defesa do alvo ignorada por 3 s',2.5,'pierce'],
 final:['Desfecho','dano contra alvos abaixo de 35% de vida',3,'slash'],
 incendio:['Incêndio','do ataque em queimadura por 4 s',11,'fire'],
 barreira:['Refúgio','da vida máxima em barreira',1.5,'shield'],
 onda:['Ressonância','do ataque em onda contra até três alvos',4,'burst'],
 prender:['Nó cego','de chance de imobilizar por 0,6 s',10,'chain'],
 emboscada:['Emboscada','dano no primeiro golpe da espreita',6,'eye'],
 choque:['Descarga','do ataque em raio contra o alvo eletrizado',12,'bolt'],
 paralisar:['Interrupção','de chance de paralisar por 0,4 s',12,'bolt'],
 reserva:['Reserva','da energia máxima recuperada',2,'orb'],
 abrigo:['Abrigo','da vida máxima de cada aliado em escudo',1,'shield'],
 uniao:['União','velocidade de ataque da party',1.25,'star'],
 resgate:['Resgate','da potência de cura para o aliado mais ferido',16,'heart'],
 purificar:['Purificação','de chance de remover uma lentidão da party',15,'wind'],
 chuva:['Chuva','da potência de cura em regeneração coletiva por 3 s',10,'heart']
};
const trees=styles.map(([classId,id,name,summary,rows],index)=>{
 const icon='assets/ui/combat-styles/'+id;
 const branches=rows.map(row=>row[0]);
 const nodes=Array.from({length:12},(_,i)=>{
  const tier=Math.floor(i/3),column=i%3;
  const [branch,trigger,keys]=rows[column],key=keys.split(' ')[tier];
  const [title,effect,step,symbol]=effects[key],maxLevel=[3,3,2,2][tier];
  const levels=Array.from({length:maxLevel},(_,j)=>Math.round(step*(j+1)*100)/100);
  const parents=tier?[i-3]:[];
  if(tier===2)parents.push(3+(column===1?(index%2?0:2):1));
  const format=v=>String(v).replace('.',',')+'%';
  return {id:id+'-'+i,icon:icon+'-'+i+'.webp',symbol,branch,name:title+' · '+branch,
   currentLevel:0,maxLevel,levels,parents,trigger,text:'+'+format(step)+' '+effect,
   ranks:levels.map(format),mastery:tier===3};
 });
 const eyes=[24,29,26,22,29,33,30,21,29,34,23,28,29,22,31,32,27,27,12,13,11][index];
 return {id,classId,name,summary,branches,nodes,eyes,icon:icon+'.webp',portrait:icon+'-scene.webp'};
});
if(typeof module!=='undefined'&&module.exports)module.exports=trees;

// Only the open panel owns a cursor. Browsing never touches the player object.
function preview(host,initial){
 const names=root.MareCharacterCatalog.classNames;
 let group,tree;
 host.innerHTML=`<header><label>Classe <select aria-label="Consultar classe">${Object.entries(names).map(([id,name])=>`<option value="${id}">${name}</option>`).join('')}</select></label><strong>Em breve</strong></header>
 <nav aria-label="Prévia de estilos"></nav>
 <div class="cs-content"><div class="cs-map"></div><aside aria-live="polite"></aside></div>`;
 const select=host.querySelector('select'),nav=host.querySelector('nav'),map=host.querySelector('.cs-map'),info=host.querySelector('aside');
 const image=item=>`<img src="${item.icon}" alt="" draggable="false">`;
 function inspect(i){
  info.scrollTop=0;
  const n=tree.nodes[i];
  map.querySelectorAll('button').forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)));
  map.querySelectorAll('path').forEach(p=>p.classList.toggle('lit',Number(p.dataset.to)===i));
  const requires=n.parents.map(j=>tree.nodes[j].name+' nv. 2').join(' ou ');
  info.innerHTML=`<p class="cs-short-description">${tree.summary}</p><div class="cs-splash" aria-hidden="true"><b>${tree.name}</b></div><div class="cs-heading">${image(n)}<div><small>${n.mastery?'Maestria exclusiva':'Passiva'} · 0/${n.maxLevel}</small><h3>${n.name}</h3></div></div>
    <p>${n.trigger}, <b>${n.text}</b> por nível.</p>
    <div class="cs-ranks">${n.ranks.map((v,k)=>`<span>Nv. ${k+1} <b>+${v}</b></span>`).join('')}</div>
    <p><b>Requisito</b> · ${requires||'Início do ramo'}${n.mastery?' · Apenas uma maestria por estilo.':''}</p>
    <small>Prévia sem bônus ativos. Efeitos de até 3 s, salvo indicação. Intervalo de ${n.mastery?15:8} s. Sem acúmulo ou reativação em cadeia. Controle com meia duração em PvP e sem efeito em chefes.</small>`;
 }
 function showStyle(s){
  tree=group[s];
  nav.querySelectorAll('button').forEach((b,j)=>b.setAttribute('aria-pressed',String(j===s)));
  host.style.setProperty('--eyes',tree.eyes+'%');
  host.style.setProperty('--scene','url("'+tree.portrait+'")');
  const point=i=>{
   const column=i%3-1,tier=Math.floor(i/3);
   return {x:150+column*[94,112,83,104][tier],y:350-100*tier+(column?7:-7)};
  };
  const paths=tree.nodes.map((n,i)=>n.parents.map(j=>{
   const a=point(j),b=point(i);
   return `<path data-to="${i}" d="M${a.x} ${a.y} C${root.MareTalentUI.branchCurve(a,b).join(' ')}"/>`;
  }).join('')).join('');
  map.innerHTML=`<p class="cs-description">${tree.summary}</p><div class="cs-branches">${tree.branches.map(v=>`<b>${v}</b>`).join('')}</div>
   <div class="cs-tree"><svg aria-hidden="true" viewBox="0 0 300 400" preserveAspectRatio="none">${paths}</svg>
   ${tree.nodes.map((n,i)=>`<button type="button" data-node="${i}" style="left:${point(i).x/3}%;top:${point(i).y/4}%" aria-label="${n.name}, nível 0 de ${n.maxLevel}">${image(n)}<span>0/${n.maxLevel}</span></button>`).join('')}</div>`;
  inspect(0);
 }
 function browse(){
  group=trees.filter(t=>t.classId===select.value);
  nav.innerHTML=group.map((t,i)=>`<button type="button" data-style-index="${i}" style="--eyes:${t.eyes}%"><img class="cs-art" src="${t.portrait}" alt="">${image(t)}<span>${t.name}</span></button>`).join('');
  showStyle(0);
 }
 select.value=names[initial]?initial:'sword';
 select.onchange=browse;
 nav.onclick=e=>{const b=e.target.closest('button');if(b&&b.getAttribute('aria-pressed')!=='true')showStyle(+b.dataset.styleIndex)};
 map.onclick=e=>{const b=e.target.closest('button');if(b)inspect(+b.dataset.node)};
 browse();
}
root.MareCombatStylePreview=preview;
})(globalThis);
