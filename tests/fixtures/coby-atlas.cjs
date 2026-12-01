'use strict';
// Small metadata fixture for animation/loader contracts; it is not shipped art.
const loadouts=[
 ['sword','sword_sabre'],['brawler','brawler_bare'],['gunner','gunner_rifle'],
 ['rogue','rogue_dual_daggers'],['cyborg','cyborg_cannon'],
 ['strategist','strategist_staff'],['healer','healer_staff']
].map(([classId,id])=>({classId,id}));
const skills={
 sword:[{clip:'special_sword_tide'},{clip:'special_sword_horizon'}],
 brawler:[{clip:'attack_brawler_bare',bodyShared:true},{clip:'guard_brawler_bare'}],
 gunner:[{clip:'attack_gunner_rifle',bodyShared:true},{clip:'burst_gunner_rifle'}],
 rogue:[{clip:'attack_rogue_dual_daggers',bodyShared:true},{clip:'dance_rogue_dual_daggers'}],
 cyborg:[{clip:'taunt_cyborg_cannon'},{clip:'guard_cyborg_cannon'}],
 strategist:[{clip:'channel_strategist_staff'},{clip:'channel_strategist_staff',bodyShared:true}],
 healer:[{clip:'channel_healer_staff'},{clip:'bless_healer_staff'}]
};
const clips={},sources={};
function add(id,classId,loadout,kind){
 const clip={id,classId,loadout,kind,framesPerDirection:8,loop:['idle','walk'].includes(kind),fps:kind==='idle'?5:8,
  contactFrame:['idle','walk'].includes(kind)?null:4,frames:{},directions:{},complete:true};
 for(const direction of ['south','north','east','west']){
  const source=id+'__'+direction;
  sources[source]={file:'atlases/'+id+'/'+direction+'.png',size:[2048,1024],sha256:'a'.repeat(64),sourceSha256:'b'.repeat(64)};
  clip.frames[direction]=Array.from({length:8},(_,frame)=>({rect:[(frame%4)*512,Math.floor(frame/4)*512,512,512],anchor:[direction==='west'?255:256,448],visibleBounds:[156,128,356,449]}));
  clip.directions[direction]={source,scale:.3,bodyHeight:320,frameSize:[512,512],pivot:[256,448]};
 }
 clips[id]=clip;
}
for(const {id,classId} of loadouts)for(const kind of ['idle','walk','attack','hurt'])add(kind+'_'+id,classId,id,kind);
for(const {id,classId} of loadouts)for(const skill of skills[classId])if(!clips[skill.clip])add(skill.clip,classId,id,'skill');
add('cast_palm_shared','all','brawler_bare','cast');
module.exports={version:1,skinId:'visual_completo_coby',worldBodyHeight:96,worldPresentation:{mirrorWest:true},loadouts,skills,clips,sources};
