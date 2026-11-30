const {test}=require('node:test'),assert=require('node:assert/strict');
const A=require('../character-appearance.js');
test('old characters receive safe cosmetic defaults without mutation',()=>{const p={classId:'sword',paperDollLook:{hair:'bald',outfit:'base'}};const before=JSON.stringify(p);assert.equal(A.read(p).hairStyle,'none');assert.equal(A.read(p).gender,'masculino');assert.equal(JSON.stringify(p),before);});
test('cosmetic draft is independent, validated and preserves compatible choices across gender',()=>{const p={classId:'rogue',attributes:{str:12},equipment:{head:{def:19}},appearance96:{gender:'feminino',hairStyle:'hair-topknot',hairColor:'violet',eyeStyle:'face-almond',eyeColor:'green',skinColor:'ebony'}};const a=A.read(p);assert.equal(a.gender,'feminino');assert.equal(a.hairColor,'violet');const next=A.apply(p,{...a,gender:'masculino'});assert.equal(p.appearance96.gender,'feminino');assert.equal(next.appearance96.hairStyle,'hair-topknot');assert.deepEqual(next.attributes,p.attributes);assert.deepEqual(next.equipment,p.equipment);assert.equal(A.read({appearance96:{gender:'invalid',skinColor:'bad',eyeColor:'bad'}}).skinColor,A.defaults.skinColor);});
test('eye recoloring touches only explicit iris indices and preserves alpha',()=>{const pixels=new Uint8ClampedArray([10,20,30,255,255,255,255,255,0,0,0,255,1,2,3,0]);const out=A.recolorEyes(pixels,[[0,2]],'green');assert.deepEqual([...out.slice(4)],[...pixels.slice(4)]);assert.notDeepEqual([...out.slice(0,3)],[...pixels.slice(0,3)]);assert.equal(out[3],255);assert.deepEqual([...A.recolorEyes(pixels,[],'green')],[...pixels]);});
test('appearance draft commits atomically only after successful persistence',()=>{const p={name:'Original',classId:'sword'},a={...A.defaults,gender:'feminino'};let written;const next=A.commit(p,a,n=>{written=JSON.parse(JSON.stringify(n));return true;});assert.equal(next.appearance96.gender,'feminino');assert.equal(written.appearance96.gender,'feminino');assert.equal(p.appearance96,undefined);assert.equal(A.commit(p,a,()=>false),null);assert.throws(()=>A.commit(p,a,()=>{throw Error('full');}));assert.equal(p.appearance96,undefined);});

test('production outfit takes persistent cosmetics; rehearsal remains explicit',()=>{const L=require('../paper-doll-96-lobby.js'),p={appearance96:{...A.defaults,gender:'feminino',hairStyle:'hair-topknot',hairColor:'silver',eyeStyle:'face-almond',eyeColor:'amber',skinColor:'dark'},paperDollLook:{hair:'bald'},equipment:{}};assert.deepEqual(L.appearanceLook({paperDollLook:{hair:'short-black'}},L.defaults,true),L.defaults,'old saves keep the original skin and eye colours until confirmation');const prod=L.outfit({styles:[]},p,L.defaults,{production:true});assert.equal(prod.look.hair,'hair-topknot');assert.equal(prod.look.eyeColor,'amber');assert.equal(prod.look.skin,'dark');const rehearsal=L.outfit({styles:[]},p,L.defaults,{production:false});assert.equal(rehearsal.look.hair,'original');});

test('AI brown hair separates warm forehead matte before palette recoloring',()=>{const {separateGeneratedHairSkin}=require('../tools/paper_doll_96_head_materials.cjs');const p=new Uint8ClampedArray(128*128*4);p.set([253,186,122,255],(26*128+64)*4);p.set([174,83,45,255],(22*128+64)*4);const out=separateGeneratedHairSkin(p);assert.equal(out[(26*128+64)*4+3],0);assert.deepEqual([...out.slice((22*128+64)*4,(22*128+64)*4+4)],[174,83,45,255]);assert.equal(p[(26*128+64)*4+3],255);});

test('short AI hair never owns canonical ear or neck skin, including dark shadows',()=>{const {separateGeneratedHairSkin}=require('../tools/paper_doll_96_head_materials.cjs');const p=new Uint8ClampedArray(128*128*4),head=new Uint8ClampedArray(p.length);for(const [x,y]of [[57,36],[59,43]]){const i=(y*128+x)*4;p.set([95,55,30,255],i);head.set([220,140,80,255],i);}p.set([95,55,30,255],(28*128+56)*4);const out=separateGeneratedHairSkin(p,head,'east');assert.equal(out[(36*128+57)*4+3],0);assert.equal(out[(43*128+59)*4+3],0);assert.equal(out[(28*128+56)*4+3],255);});

test('a base feminina aprovada pode ser criada e personalizada sem alterar equipamentos ou o save anterior',()=>{
 assert.equal(A.genderAvailable('feminino'),true);
 assert.equal(A.genderAvailable('feminino','masculino'),true);
 assert.equal(A.genderAvailable('feminino','feminino'),true);
 assert.equal(A.genderAvailable('masculino','feminino'),true);
 assert.equal(A.genderAvailable('inexistente'),false);
 const female={...A.defaults,gender:'feminino'};assert(A.canSaveAppearance(female,female));
 assert(A.canSaveAppearance({...female,eyeColor:'amber'},female));
 assert(A.canSaveAppearance(female));
 assert.equal(A.lockedGender('feminino'),false);
 assert.doesNotMatch(A.fields(A.defaults),/<option value="feminino"[^>]*disabled/);
 assert.doesNotMatch(A.fields(female,'profile','feminino'),/<select\b[^>]*\bdisabled\b/);
 const saved={appearance96:female,equipment:{coat:{def:6},weapon:{def:1}},level:42};
 const before=JSON.stringify(saved),next=A.commit(saved,{...female,hairStyle:'hair-long',eyeColor:'amber'},()=>true);
 assert.equal(next.appearance96.hairStyle,'hair-long');assert.equal(next.appearance96.eyeColor,'amber');
 assert.deepEqual(next.equipment,saved.equipment);assert.equal(next.level,42);assert.equal(JSON.stringify(saved),before);
 assert.equal(A.read({appearance96:{gender:'feminino'}}).gender,'feminino');
 assert.equal(A.read({appearance96:{gender:'female',hairColor:'pink'}}).gender,'feminino');
});
