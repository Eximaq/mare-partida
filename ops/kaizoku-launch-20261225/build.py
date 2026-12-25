from pathlib import Path as P
import json,hashlib,re,shutil,tempfile
here=P(__file__).resolve().parent
if not __debug__: raise RuntimeError("Verificações obrigatórias")
work=tempfile.TemporaryDirectory()
prepared=P(work.name)
for change in json.loads((here/'base24.json').read_text()):
 path=P(change['src'])
 dest=prepared/change['dest']
 assert dest.is_relative_to(prepared) and '..' not in dest.parts
 value=path.read_text() if path.is_file() else ''
 assert hashlib.sha256(value.encode()).hexdigest()==change['before'],path
 for a,b,t in reversed(change['edits']):value=value[:a]+t+value[b:]
 assert hashlib.sha256(value.encode()).hexdigest()==change['after'],dest
 dest.parent.mkdir(exist_ok=True,parents=True)
 dest.write_text(value)
B=P('base')
A=prepared/'anterior'
O=P('pacote')
C='apps/game-server/dist/characters/'
G='apps/game-server/dist/gameplay/'
S='packages/shared/dist/schemas/'
def src(f):return ((A/f) if (A/f).is_file() else (B/f)).read_text()
def write(f,s):
 p=O/f
 p.parent.mkdir(exist_ok=True,parents=True)
 p.write_text(s)
def cut(s,a,b,t=''):
 i=s.index(a)
 return s[:i]+t+s[s.index(b,i):]
def rep(s,a,b):
 assert s.count(a)==1,a
 return s.replace(a,b)
shutil.copytree(A,O,dirs_exist_ok=True)
def m(f):return (here/'motor'/f).read_text()
s=src('forge-system.js')
s=re.sub('extras:([1-6]),sockets',lambda x:'extras:'+str([1,1,1,2,3,3][int(x[1])-1])+',sockets',s)
s=cut(s,'  function rollExtras','  const generationRules',m('linhas.js'))
s=cut(s,'  function qualityPool','  function generateItem')
s=cut(s,'    const bounds=extraRange(item.level,item.rarity),count=',"  const weaponFragment=",'''    item.potential=p;
    item.generation={version:2,family,nativeRarity,source,baseMultiplier:mult};
    item.baseStats={attack:d.attack||0,defense:d.defense||0,hp:d.hp||0};
    item.baseAttributes=Object.fromEntries(keys.map(k=>[k,0]));
    item.extras=rollExtras(item,d,random);
    return item;
  }
''')
s=s.replace('generationRules=Object.freeze({version:1','generationRules=Object.freeze({version:2').replace('gearChance??.06','gearChance??.01').replace("cWeight:15,scale:10000}","cWeight:15,scale:100000}")
s=s.replace('item.generation?.version===1','item.generation?.version>=1')
s=cut(s,'    // Intrinsic class','    if(hasDurability(item,defs)&&durabilityOf(item,defs)<80' if 'if(hasDurability(item,defs)&&durabilityOf(item,defs)<80' in s else '    if(hasDurability(item,defs)&&durabilityOf(item)<80', '''    // Legacy random lines and innate attributes never contribute after reset.
''')
s=rep(s,'    return result;\n  }\n  function aggregate','    return item.generation?.version===2?officialBases(result,item,d):result;\n  }\n  function aggregate') if '    return result;\n  }\n  function aggregate' in s else rep(s,'result[key]*=equipmentStatFactor;\n    return result;', 'result[key]*=equipmentStatFactor;\n    return item.generation?.version===2?officialBases(result,item,d):result;')
s=cut(s,'  function reforgeCost','  const equipmentFusionCount')
s=cut(s,'  function rollLine','  const allGear=')
s=cut(s,"      }else if(type==='reforge'","      }else return fail('Operação")
s=s.replace('reforgeCost,','').replace('item.reforgeAttempts=int(item.reforgeAttempts);','delete item.reforgeAttempts;')
write('forge-system.js',s)
p=S+'original-inventory.js'
s=cut(src(p),'    z.strictObject({ ...item, type: z.literal("reforge")','\n]);')
write(p,s.replace('version: z.union([z.literal(0), z.literal(1)])','version: z.union([z.literal(0), z.literal(1), z.literal(2)])').replace('}).superRefine((item, ctx) => {', '''}).superRefine((item, ctx) => {
    // Accept only the old serialized counter. Drop it before stats and responses.
    if(item.reforgeAttempts!==undefined)delete item.reforgeAttempts;'''))
write('character-system.js',next((prepared/'cliente24').glob('kz-character-system-*.js')).read_text().replace('gearChance:.06','gearChance:.01'))
write('chronicles-rules.js',rep(src('chronicles-rules.js'),'poneglyphDropChance:.001','poneglyphDropChance:.0001'))
p='character-catalog.js'
d=json.loads((here/'curva.json').read_text())
cost=json.dumps([r[1] for r in d['levels']])
s=src(p).replace('const xpCurveVersion=5','const xpCurveVersion=6').replace('function xpNeeded(level){','function betaCost(level){').replace('pastCost=type===4','pastCost=type===5?betaCost:type===4')
s=s.replace('function migrateXP(save){','const officialCosts='+cost+''';
function xpNeeded(level){
  if(!Number.isSafeInteger(level)||level<1||level>1000000)throw new RangeError('XP precision limit');
  return officialCosts[level-1]??(officialCosts.at(-1)+(level-officialCosts.length)*post185Step);
}
function migrateXP(save){''')
s=cut(s,'const huntExperience=Object.freeze({','function latestHuntMap','const huntExperience=Object.freeze('+json.dumps({k:v for k,v,_ in d['islands']})+');\n')
write(p,s)
p='hunt-system.js'
s=src(p).replace('return map&&latest&&map.order<latest.order?0.5:1;', 'return map&&latest?[1,.90,.75,.60,.50][Math.min(4,Math.max(0,latest.order-map.order))]:1;').replace(':.08)*.5,potions',':.08)*.05,potions')
write(p,s)
p=C+'contracts.js'
write(p,rep(src(p),"return process.env.BETA_CHARACTER_XP_RATE === '4' ? 4 : 1;",'return 1;'))
p=C+'xp-route-1712.js'
s=cut(src(p),'// Bonus','import { Broadcast')
s=cut(s,'    if (!eligible','export function nextRoute','''    if(!eligible||!Number.isSafeInteger(level)||amount<=0n)return amount;
    return level<60?amount*2n:amount/2n;
}

'''+m('xp.js'))
write(p,s)
p=C+'progression.js'
write(p,src(p).replace('}, 20, original ?', '}, 1000000, original ?'))
p=C+'battle.js'
write(p,rep(src(p),'...k, petBaseXp: k.reward.xp,','...k, crewBonus:benefits.command, petBaseXp: k.reward.xp,'))
p=G+'inventory.js'
s=src(p).replace('import { huntXp }','import { huntBatch }')
s=rep(s,'    for (const k of kills) {','''    const ledger=kills.length && passives.petNormalHunt===true && !passives.partyBerryShares && !passives.action && !first ? await huntBatch(client,id,state) : null;
    for (const k of kills) {
        const base=ledger?battle.hunt.referenceXp(k.area,k.monster)*battle.hunt.mapXpMultiplier(k.area,ledger.level):k.reward.xp;''')
s=s.replace('k.petBaseXp ?? r.xp','ledger?Math.round(base):k.petBaseXp ?? r.xp')
s=rep(s,'    return { xp, gold, xpBySpawn, goldBySpawn };','    await ledger?.save();\n    return { xp, gold, xpBySpawn, goldBySpawn };')
s=cut(s,"        const earned = huntXp(normalXp" ,"        xp += earned;",'''        const earned = ledger ? ledger.award(base*(1+(k.crewBonus??0))*(1+(territory?.combatXp??0)),bonus.bonus,boosts) : normalXp+BigInt(bonus.bonus);
''')
s=cut(s,"        if (require('../../../../haki-system.js').drop(", "        const poneglyphDef =")
write(p,s)
p=C+'party-worker.js'
s=src(p).replace('import { huntXp }','import { huntBatch }')
s=rep(s,'const rewards = new Map(), victories','const ledgers=new Map(), rewards = new Map(), victories')
s=rep(s,'const actor = actors.find(a => a.id === id), factor = E.hunt.mapXpMultiplier(k.area, actor.state.level)', '''const actor = actors.find(a => a.id === id);
                                if(room.kind==='hunt'&&!ledgers.has(id))ledgers.set(id,await huntBatch(c,id,actor.state));
                                const ledger=ledgers.get(id),factor=E.hunt.mapXpMultiplier(k.area,ledger.level)''')
s=rep(s,"            if (room.kind === 'hunt') {\n                for (const a of actors) {","            for(const ledger of ledgers.values())await ledger.save();\n            if (room.kind === 'hunt') {\n                for (const a of actors) {")
s=cut(s,'                                const earned = huntXp','                                rewards.set(id','''                                const granted = services.reward(normal + BigInt(petBonus.bonus), bonus.command, 'command');
                                const earned = room.kind==='hunt' ? ledger.award(shares[id]*factor*(1+(actor.crewBenefits.command??0))*(1+(actor.territory?.combatXp??0)),granted-normal,actor.rewardSnapshot.boosts) : granted;
''')
write(p,s)
p='coliseu-rules.js'
s=cut(src(p).replace('2026-12-06T03:00:00.000Z','2026-12-25T20:00:00.000Z'),' function eligibleOpponents',' const rewards=',m('hall.js'))
s=s.replace('preferredPowerRatio:1.35,maxPowerRatio:1.75','preferredPowerRatio:1.05,maxPowerRatio:1.25').replace("number===1?'Temporada 1 - NOVA ERA - BETA TESTERS.':'Temporada '+number","'Temporada '+number")
write(p,s)
p=C+'coliseu.js'
s=src(p).replace('import { randomUUID }','import { createHash, randomUUID }')
s=cut(s,'async function issueHall','async function storedHall',m('liga.js'))
s=rep(s,'attempt,opponent_ids,created_at FROM','attempt,opponent_ids,build_keys,created_at FROM')
s=rep(s,'WHERE ch.id=ANY($1::uuid[])','WHERE ch.id=ANY($1::uuid[]) AND p.level>=50')
s=rep(s,'const current = currentHall(hall, seasonId, day, used);','const current = currentHall(hall, seasonId, day, used) && hall.build_keys?.[id]===fingerprint(mine);')
s=rep(s,'candidates = await hallCandidates(c, hall.opponent_ids, seasonId);','candidates = (await hallCandidates(c, hall.opponent_ids, seasonId)).filter(p=>hall.build_keys[p.id]===fingerprint(p.fighter));')
s=rep(s,'opponent_ids,created_at)\n   VALUES($1,$2,$3,$4,$5,$6,$7)','opponent_ids,created_at,build_keys)\n   VALUES($1,$2,$3,$4,$5,$6,$7,$8)')
s=rep(s,'created_at=EXCLUDED.created_at`, [id, hall.id, seasonId, day, used, hall.opponent_ids, now]', '''created_at=EXCLUDED.created_at,build_keys=EXCLUDED.build_keys`, [id, hall.id, seasonId, day, used, hall.opponent_ids, now,
            JSON.stringify({[id]:fingerprint(mine),...Object.fromEntries(candidates.map(p=>[p.id,fingerprint(p.fighter)]))})]''')
s=rep(s,'    const other = selected.fighter, matchId',"""    if (hall.build_keys?.[id]!==fingerprint(mine)||hall.build_keys?.[selected.id]!==fingerprint(selected.fighter))
        throw new AuthFault(409,'coliseu_hall_changed');
    const other = selected.fighter, matchId""")
write(p,s)
write(C+'legacy.js',m('legacy.js'))
p=C+'mail.js'
s="import {historic,locate,pack,redeem} from './legacy.js';\n"+src(p)
s=rep(s,'...(betaLetter(row) ?', '...(historic(row)?{attachments:[]}:betaLetter(row) ?')
s=rep(s,'        if (betaLetter(letter)) {',"""        const right=historic(letter)?await locate(client,characterId,letter):null;
        if(right&&right.kind!=='skin'){
            await redeem(client,characterId,right);
            result.claimed.push(letter.id);
            continue;
        }
        if (betaLetter(letter)) {""")
s=rep(s,'parseAttachments(characterId, letter.attachments)','parseAttachments(characterId,right?pack(right,characterId,getGameCatalog().items):letter.attachments)')
s=rep(s,'        collection = routed.collection;', '        if(right)await redeem(client,characterId,right);\n        collection = routed.collection;')
write(p,s)
p=C+'social-contacts.js'
s="import {wardrobeFor} from './legacy.js';\n"+src(p)
s=rep(s,'beta:row.beta===true','...await wardrobeFor(client,id)')
s=rep(s,'if (inputs && equipment && !hideItems)','if (inputs && equipment && (!hideItems||id===target))')
write(p,s)
p=C+'peer-appearance.js'
s=src(p).replace('    if (!hidden)\n        for (const slot of visibleSlots) {',"""    for (const slot of visibleSlots) {
            if(hidden&&slot==='akuma_no_mi')continue;""").replace('equippedCosmetics(cosmetics, hidden)','equippedCosmetics(cosmetics, false)')
write(p,s)
p=C+'profile.js'
s="import {wardrobeFor} from './legacy.js';\n"+src(p)
s=rep(s,"    if(input.action==='profile.preferences'&&input.payload.refill){","""    if(input.action==='profile.preferences'&&(input.payload.profileBanner||input.payload.profileFrame)){
        const allowed=await wardrobeFor(client,id);
        if((input.payload.profileBanner&&!allowed.banners.includes(input.payload.profileBanner))||
           (input.payload.profileFrame&&!allowed.frames.includes(input.payload.profileFrame)))throw new AuthFault(409,'cosmetic_not_owned');
    }
    if(input.action==='profile.preferences'&&input.payload.refill){""")
write(p,s)
p=S+'profile.js'
write(p,src(p).replace("'ocean', 'ember', 'forest'","'ocean','ember','forest','snow-0','snow-1','snow-2'").replace('profileBanner: profileBannerSchema.optional()',"""profileFrame:z.enum(['default','winter-0','winter-1','winter-2','winter-3','bronze','prata','ouro','platina','diamante','mestre','lenda']).optional(),profileBanner: profileBannerSchema.optional()"""))
p='cosmetics.js'
slots=['head','legs','boots','coat','gloves']
drum=[dict(id=f'drum-{i}-{k}',slot=k,layer='drum',name=names[j]+' · '+['Primeira Neve','Neve Rosa','Geada'][i],description='Visual permanente de Drum. Vinculado à conta.',grantOnly=True,sendable=False,icon=f'kz25-drum-{i}-{k}.webp') for i,names in enumerate([['Cachecol','Calça','Botas','Casaco','Luvas'],['Tricórnio','Calça','Botas','Sobretudo','Luvas'],['Quepe','Calça','Botas','Manto','Luvas']]) for j,k in enumerate(slots)]
write(p,src(p).replace('const definitions=Object.freeze([','const definitions=Object.freeze([...'+json.dumps(drum,ensure_ascii=False)+',').replace("body:item.layer==='law'","body:item.layer==='drum'||item.layer==='law'"))
p=S+'contracts.js'
write(p,src(p).replace('.min(50).max(250)','.min(50).max(25000)'))
p=C+'contracts.js'
contracts=[]
for l,(_,_,idx) in enumerate(d['levels'],1):
 _,_,k=min((abs(l-n),n,-i) for name,n,a in d['mobs'] for i,(area,xp,level) in enumerate(d['islands']) if a==area and i<=idx)
 contracts.append(d['islands'][-k][1])
s='const missionBase='+json.dumps(contracts)+';\n'+(O/p).read_text()
s=rep(s,"        if(period==='daily' && mission.current>=mission.target) await client.query(\"SELECT mare_game.drum_credit($1,'contract',0)\",[id]);","""        if(mission.current>=mission.target){
            const {rows:[hero]}=await client.query('SELECT level FROM mare_game.character_progression WHERE character_id=$1',[id]);
            mission.xp=missionBase[Math.min(missionBase.length,hero.level)-1]*(period==='daily'?7:49);
        }""")
s=s.replace('missions: contracts.periodMissions(period)','missions: contracts.periodMissions(period).map(q=>({...q,xp:missionBase[Math.min(missionBase.length,clock.level)-1]*(period==="daily"?7:49)}))')
write(p,s)
p='attribute-rules.js'
s=next((prepared/'cliente24').glob('kz-attribute-rules-*.js')).read_text()
write(p,s.replace('+d.healthRegen*10+', '+(d.healthRegen-Math.max(0,(d.vitalityHealthRegen||0)-d.maxHP*.01))*10+'))
write('item-catalog.js',re.sub(r"\+signatureNames\[signatureStat\]\+' garantido.*?linha\.'", "+'Atributos sorteados ao obter a peça.'",src('item-catalog.js')))
write('berry-costs.js',src('berry-costs.js').replace('reforge:100,',''))
p=C+'coliseu.js'
write(p,(O/p).read_text().replace('const offers = mine && season.open','const offers = mine && who.level>=50 && season.open'))
p=C+'display-titles.js'
write(p,re.sub('   EXISTS\\(SELECT 1 FROM mare_game.social_mail.*? AS beta','   false AS beta',src(p)))
U=P('../producao')
web=P('client/dist')
web.mkdir(parents=True,exist_ok=True)
html=(U/'game.html').read_text()
names={k[3:-20]:k for k in re.findall(r'kz-[\w-]+-[a-f0-9]{16}\.js',html)}
assert names['game']=='kz-game-65254f40baab3b41.js'
def client(name):return (U/'dist'/names[name]).read_text()
scripts={}
for f in (prepared/'cliente24').glob('*.js'):
 if f.name[3:-20] in names:scripts[f.name[3:-20]]=f.read_text()
for p in O.glob('*.js'):
 if p.stem in names:scripts[p.stem]=p.read_text()
tag=""",reforge:['itemId'],reforgeLine:['itemId','line']"""
s=scripts['game']
s=cut(s,'globalThis.MareDrum=(()=>','\n})();\n',"""globalThis.MareDrum=(()=>{
const noop=()=>{};
return {connect:noop,actors:noop,profile:()=>'',title:()=>'',port:noop,portStage:()=>-1,preparePort:async()=>{},syncDeadline:noop}""")
s=re.sub(r'^ +if\(worldView.*?MareDrum.aura.*$',"    if(worldView&&!mapSilhouette)KzHall.flakes(c,game,x,y,reducedFX,true);",s,flags=re.M)
s=re.sub(r'^ +if\(peer.*?MareDrum.aura.*$',"    if(peer.flakesMs)KzHall.flakes(ctx,peer,peer.x,peer.y,reducedFX);",s,flags=re.M)
s=cut(s,"      if(['reforge','reforgeLine'].includes(command.type)){","      showConfirmation(summary.title")
s=re.sub(r"^    b=e.target.closest\('\[data-forge-reforge-.*$",'',s,flags=re.M)
s=s.replace(tag,'').replace("'reforge','reforgeLine',","").replace("'reforge',","").replace("forgeUI.reforgePage=0;","")
s=s.replace('  async function setProfileBanner(id){',"""  globalThis.kzSaveLook=async(key,value)=>{
    if(!ONLINE_GAME||!game||!['profileFrame','profileBanner'].includes(key))return false;
    const id=game.characterId;
    const ok=await onlineItemCommand('profile.preferences',{[key]:value});
    if(ok&&game?.characterId===id){MareDossier.invalidate();renderPanel();return true}
    return false;
  };
  async function setProfileBanner(id){""")
s=rep(s,"'%':fmt(r.value):", "'%':fmt(Math.round(r.value)):")
scripts['game']=s.replace("reforgeMode:'line',","")
s=client('game-session').replace(tag,'')
s=s.replace("k==='profileBanner'?['ocean','ember','forest'].includes(v)","k==='profileFrame'?Object.hasOwn(KzHall.frames,v):k==='profileBanner'?Object.hasOwn(KzHall.banners,v)")
scripts['game-session']=s
s=client('forge-ui').replace("['reforge','Reforja'],","").replace("&&type!=='reforgeLine'","")
s=cut(s,'    function reforgeChanges','    const preview=changed')
s=cut(s,"    if(ui.tab==='reforge'&&item){","    const tip={")
s=re.sub(r"^ \['reforge','Mudar.*$",'',s,flags=re.M)
s=s.replace("'upgrade','reforge','repair','imbue'","'upgrade','repair','imbue'").replace("||(ui.tab==='reforge'&&result.type==='reforgeLine')",'')
scripts['forge-ui']=re.sub(",reforge:'Escolha uma linha[^']*'","",s)
scripts['operation-summary']=cut(client('operation-summary'),"    }else if(['reforge','reforgeLine']","    }else m.error=")
scripts['kaizoku-guide']=client('kaizoku-guide').replace(' Reforja para alterar o equipamento,','')
scripts['equipment-comparison']=re.sub('Todos os extras atuais.*?reconstruído\\.', 'Linhas permanentes sorteadas ao obter o equipamento.',client('equipment-comparison')).replace('Extras da reforja','Atributos da peça').replace("maximumFractionDigits:digits","maximumFractionDigits:0")
scripts['cosmetic-art']=client('cosmetic-art').replace("item?.layer==='law'||layers","item?.layer==='law'||item?.layer==='drum'||layers")
s=client('player-v6-runtime')
s=rep(s,'root.MareDrumRig.apply(player.drumLook,selection,decorations);',"""for(const [slot,id] of Object.entries(decorations)){
      const match=/^drum-([012])-(head|coat|legs|boots|gloves)$/.exec(id);
      if(match&&slot===match[2]){selection[slot]='drum'+match[1]+'-'+slot;delete decorations[slot]}
    }""")
scripts['player-v6-runtime']=s.replace("&&(projected?.shown||chosen).head!=='straw-hat-v3'", "&&!['drum-0-head','straw-hat-v3'].includes((projected?.shown||chosen).head)").replace("&& (projected?.shown||chosen).head!=='straw-hat-v3'", "&&!['drum-0-head','straw-hat-v3'].includes((projected?.shown||chosen).head)").replace("slot==='head'?{hairPolicy:'none'}","slot==='head'&&i!==0?{hairPolicy:'none'}")
s=client('player-hub').replace('hidden=!!g.preferences?.hideItems','hidden=false').replace('mount(body,ctx.game,!!ctx.game.preferences?.hideItems)','mount(body,ctx.game,false)')
s=cut(s,'  const custom=`<div class="kp-custom"','  const details=',"""  const custom='<div class="regalia-menu"></div>';
""")
scripts['player-hub']=s
s=client('profile-sheet')
s=cut(s,' const beta=',' function render',' const beta=data=>KzHall.awards(data);\n')
s=s.replace("const titleText=lost?", """const titleText=title==='Membro da Era de Ouro'?'<span class="kz-gold">Membro da Era de Ouro</span>':lost?""")
s=s.replace('const equipment=hidden?{}:{...p.equipment}','const equipment={...p.equipment}').replace('cosmetics:!hidden&&skin?', 'cosmetics:skin?')
s=s.replace('    if(!sheet)return;', '    if(!sheet)return;')
s=cut(s,"  const badge=sheet.querySelector('.kp-awards');","\n }","  KzHall.dress(sheet,p.publicProfile?.summary||p.summary||{});")
s=s.replace('if(badge)badge.innerHTML=beta(data);','if(badge)badge.innerHTML=beta(data);KzHall.dress(sheet,data);')
scripts['profile-sheet']=s.replace('root.MareDossier={roles,','root.MareDossier={invalidate:()=>{self=null},roles,')
scripts['display-title-ui']=client('display-title-ui').replace("const supporter=id==='beta-golden-age';","""const supporter=id==='beta-golden-age';""")
scripts['game']=scripts['game'].replace("if(title.gold)label.classList.add('golden-display-title');","if(title.id==='beta-golden-age')label.classList.add('kz-gold');else if(title.gold)label.classList.add('golden-display-title');")
scripts['party-ui']=rep(client('party-ui'),'<div class="party-portrait">','<div class="party-portrait"${KzHall.mark(m)}>')
scripts['social-ui']=client('social-ui').replace("""'<span class="contact-face"'+playerMenuAttributes(p)""","""'<span class="contact-face"'+KzHall.mark(p)+playerMenuAttributes(p)""").replace("const visual=l.cosmetic||","const visual=l.rewardId==='launch-2026'?KzHall.mail(l):l.cosmetic||").replace("expanded?'<small>Visual</small>'","expanded?'<small>'+(l.rewardId==='launch-2026'?'Legado':'Visual')+'</small>'")
scripts['coliseu-ui']=client('coliseu-ui').replace('de poder e elo próximos','com Poder de combate semelhante').replace('A lista renova após cada desafio.', 'A lista muda a cada desafio. O elo desempata entre rivais de Poder semelhante.').replace("""'<span class="coliseu-profile-face"'+(root.""","""'<span class="coliseu-profile-face"'+KzHall.mark(p)+(root.""").replace("faixa de poder e elo","faixa de poder")
scripts['hud3']=rep(client('hud3'),'\'<span class="face"><canvas data-face=','\'<span class="face"\'+KzHall.mark({profileFrame:canvas?.parentElement?.dataset.moldura,frameUntil:Number.MAX_SAFE_INTEGER})+\'><canvas data-face=')

edge=(here/'web/hall.css').read_text().split('.face[data-moldura]',1)[1]
scripts['hud3']=rep(scripts['hud3'],"'<style>'+css+'</style>", "'<style>'+css+"+json.dumps('.face[data-moldura]'+edge)+"+'</style>")
for f in ['hall.js','hall.css']:shutil.copy(here/'web'/f,web/('kz25-'+f))
html=html.replace('</head>','<link rel="stylesheet" href="/kz25-hall.css"></head>').replace('<script defer src="/kz-profile-sheet-', '<script defer src="/kz25-hall.js"></script>\n<script defer src="/kz-profile-sheet-')
ren={}
def fix(t):
 for old,new in ren.items():t=t.replace(old,new).replace(old[-19:-3],new[-19:-3])
 return t
for name in sorted(scripts,key=lambda a:(a=='game',a=='player-v6-runtime')):
 s=fix(scripts[name])
 original=names[name]
 dest='kz-'+name+'-'+hashlib.sha256(s.encode()).hexdigest()[:16]+'.js'
 (web/dest).write_text(s)
 ren[original]=dest
(web.parent/'game.html').write_text(fix(html))
P('web.json').write_text(json.dumps(ren,indent=2))
for f in O.glob('*.js'):
 if f.stem not in names and f.name+'?v=' in html:
  ver=hashlib.sha256(f.read_bytes()).hexdigest()[:16]
  dest='kz-'+f.stem+'-'+ver+'.js'
  shutil.copy(f,web/dest)
  html=re.sub(r'(?<![\w-])'+re.escape(f.name)+r'\?v=[a-f0-9]+',dest+'?v='+ver,html)
(web.parent/'game.html').write_text(fix(html))
p=C+'combat-inputs.js'
write(p,rep(src(p),'row.haki_state ?? { unlocked: false }', "row.haki_state ?? createRequire(import.meta.url)('../../../../haki-system.js').migrate({}).haki"))

p=S+'profile.js'
write(p,(O/p).read_text().replace('profileFrame:z.enum','frameUntil:z.number().int().positive().optional(),profileFrame:z.enum').replace('preferencesSchema.partial()', 'preferencesSchema.omit({frameUntil:true}).partial()'))
p=C+'profile.js'
write(p,(O/p).read_text().replace("const allowed=await wardrobeFor(client,id);","const allowed=await wardrobeFor(client,id);\n        if(input.payload.profileFrame){\n          if(!input.payload.profileFrame.startsWith('winter-')&&input.payload.profileFrame!=='default'&&allowed.expires)\n             after.preferences.frameUntil=Date.parse(allowed.expires);\n          else delete after.preferences.frameUntil;\n        }"))
p=C+'peer-appearance.js'
write(p,rep((O/p).read_text(),'return { appearance96: appearance,',"const f=preferences?.profileFrame;\n    const active=f&&(f.startsWith('winter-')||preferences.frameUntil>Date.now());\n    return { ...(active&&scope==='profile'?{profileFrame:f,frameUntil:preferences.frameUntil}:{}),appearance96: appearance,"))
p=C+'crew.js'
write(p,rep(src(p),'online: person.online, appearance96: person.appearance96,','online: person.online, appearance96: person.appearance96, profileFrame:person.profileFrame,frameUntil:person.frameUntil,'))
p=C+'coliseu.js'
s=(O/p).read_text().replace('...(input ? publicOutfit','profileFrame:input?.preferences?.profileFrame,frameUntil:input?.preferences?.frameUntil,...(input ? publicOutfit')
s=s.replace('...publicOutfit(stored.appearance96','profileFrame:stored.profileFrame,frameUntil:stored.frameUntil,...publicOutfit(stored.appearance96')
s=s.replace('if (!mine)\n        throw new AuthFault(409,', 'if (!mine || who.level<50)\n        throw new AuthFault(409,')
write(p,s)

p=C+'drum.js'
s=rep(src(p),"  if(a.op==='peers'){","  guard(!write||a.op==='emote','drum_closed');\n  if(a.op==='peers'){")
s=rep(s,"guard(p.purchases&8,'drum_locked');","guard(await one(db,\"SELECT 1 FROM mare_game.launch_rights WHERE account_id=$1 AND code='flakes' AND claimed_at IS NOT NULL\",[uid]),'drum_locked');")
write(p,s)
p=C+'lobby.js'
s=rep(src(p),' AS vip_active,',' AS vip_active,(SELECT emote_ms::float8 FROM mare_game.drum_looks WHERE hero=c.id AND emote_ms>extract(epoch from statement_timestamp())*1000-2600) flakes_ms,')
write(p,rep(s,'players.push({ ','players.push({ ...(row.flakes_ms ? {flakesMs:row.flakes_ms} : {}), '))
for path in web.glob('kz-*.js'):
 if path.name not in fix(html) and path.name not in ren.values():path.unlink()

p=C+'party.js'
s=src(p)
s=re.sub(r'publicOutfit\((m\.appearance[^)]*?pets.get\(m.character_id\)[^)]*|input.appearance[^)]*)\)',r"publicOutfit(\1, 'party')",s)
assert s.count(", 'party')")>=2
write(p,s)
p=C+'peer-appearance.js'
write(p,(O/p).read_text().replace("active&&scope==='profile'", "active&&['profile','party'].includes(scope)"))

p=C+'contracts.js'
chosen=[]
for l,(_,_,idx) in enumerate(d['levels'],1):
 _,_,k,name=min((abs(l-n),n,-i,name) for name,n,a in d['mobs'] for i,(area,xp,level) in enumerate(d['islands']) if a==area and i<=idx)
 chosen.append([name,d['islands'][-k][0]])
s='const missionMonster='+json.dumps(chosen)+';\n'+m('contracts.js')+(O/p).read_text()
s=cut(s,"        const started = period==='daily'", "        await client.query('UPDATE mare_game.' + tableByPeriod", """        const started = state.objectives.filter(o=>o.current<o.target);
        for (const kill of new Map(kills.map(k => [k.id, k])).values())
            contracts.applyDaily(state, kill);
        for(const o of started)if(o.current>=o.target){
            const amount=await lockContractValue(client,id,state.cycle,period,o);
            o.desc+=' +'+amount.toLocaleString('pt-BR')+' XP no resgate do período.';
        }
""")
s=cut(s,"            const {rows:[hero]}=await client.query", "        advanced = true;", """            mission.xp=await lockContractValue(client,id,entry.cycle,period,mission);
        }
""")
s=rep(s,'async function claimRecurring(client, id, period)', 'async function claimRecurring(client, id, requestId, state, period)')
s=rep(s,'return claimRecurring(client, id, contractId', 'return claimRecurring(client, id, requestId, state, contractId')
a=s.index("    await client.query('UPDATE mare_game.characters SET state_version=state_version+1 WHERE id=$1', [id]);",s.index("async function claimRecurring("))
s=s[:a]+"""    const {rows:[bonus]}=await client.query('SELECT COALESCE(sum(xp),0) as xp FROM mare_game.launch_contract_xp WHERE character_id=$1 AND period=$2 AND cycle=$3 AND objective=ANY($4::text[])',[id,period,entry.cycle,entry.objectives.map(o=>o.id)]);
    if(BigInt(bonus.xp)>0n)await grantContractXp(client,id,requestId,state,BigInt(bonus.xp),BigInt(state.gold));
    else """+s[a:].lstrip()
write(p,s)

# The Beta and release have identical saved actors, item IDs, map geometry and timers.
# Recognise the specific live predecessor before the geometry migration to preserve jobs.
p='world-battle.cjs'
predecessor='dc670d91efeb09ec9785c138f2ec63dadb3ac6a8e76ad31903481417f5c206fa'
s=src(p)
write(p,rep(s,'function upgradeBalance(b){',"""function upgradeBalance(b){
 // Launch: derived stats, XP and new loot change, not saved battle geometry.
 if(b?.rulesHash==='"""+predecessor+"""')b.rulesHash=rulesHash;"""))
