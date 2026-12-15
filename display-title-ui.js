'use strict';
// Presentation of already unlocked titles. This module never grants a title or
// infers a rank from its label, a character's level, or its current Coliseu elo.
((root)=>{
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const coliseuIcons=Object.freeze({
    'coliseu-diamante':'assets/ui/crew/elos/diamante.webp',
    'coliseu-mestre':'assets/ui/crew/elos/mestre.webp',
    'coliseu-lenda':'assets/ui/crew/elos/lenda.webp',
  });
  function icon(title,factionId){
    const id=typeof title?.id==='string'?title.id:'',rank=/^hierarchy-([1-8])$/.exec(id);
    const art=rank?root.MareHierarchy?.art?.(factionId,Number(rank[1])):null;
    const attributes=' data-title-icon="'+esc(id)+'" aria-hidden="true"';
    if(art)return '<span class="profile-title-icon"'+attributes+'><span class="rank-insignia" data-rank-art="'+esc(art.id)+'" style="--rank-sheet:url(\''+esc(art.sheet)+'\');--rank-x:'+art.x+'%;--rank-y:'+art.y+'%"></span></span>';
    if(Object.hasOwn(coliseuIcons,id))return '<span class="profile-title-icon profile-title-icon--special"'+attributes+'><img src="'+coliseuIcons[id]+'" alt="" width="48" height="48" decoding="async" draggable="false"></span>';
    // The crown is the existing Apoiador symbol (cell 6); other special titles
    // without mapped artwork retain the existing neutral title star (cell 2).
    const supporter=id==='beta-golden-age';
    return '<span class="profile-title-icon profile-title-icon--special'+(supporter?'':' profile-title-icon--generic')+'"'+attributes+'><span class="captain-gold-icon" style="--ci-x:2;--ci-y:'+(supporter?1:0)+'"></span></span>';
  }
  root.MareDisplayTitleUI=Object.freeze({icon});
})(globalThis);
