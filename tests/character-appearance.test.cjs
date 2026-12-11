const {test}=require('node:test'),assert=require('node:assert/strict');
const A=require('../character-appearance.js');
test('old characters receive safe cosmetic defaults without mutation',()=>{const p={classId:'sword',paperDollLook:{hair:'bald',outfit:'base'}};const before=JSON.stringify(p);assert.equal(A.read(p).hairStyle,'none');assert.equal(A.read(p).gender,'masculino');assert.equal(JSON.stringify(p),before);});
test('cosmetic draft is independent, validated and preserves compatible choices across gender',()=>{const p={classId:'rogue',attributes:{str:12},equipment:{head:{def:19}},appearance96:{gender:'feminino',hairStyle:'hair-topknot',hairColor:'violet',eyeStyle:'face-almond',eyeColor:'green',skinColor:'ebony'}};const a=A.read(p);assert.equal(a.gender,'feminino');assert.equal(a.hairColor,'violet');const next=A.apply(p,{...a,gender:'masculino'});assert.equal(p.appearance96.gender,'feminino');assert.equal(next.appearance96.hairStyle,'hair-topknot');assert.deepEqual(next.attributes,p.attributes);assert.deepEqual(next.equipment,p.equipment);assert.equal(A.read({appearance96:{gender:'invalid',skinColor:'bad',eyeColor:'bad'}}).skinColor,A.defaults.skinColor);});
test('eye recoloring touches only explicit iris indices and preserves alpha',()=>{const pixels=new Uint8ClampedArray([10,20,30,255,255,255,255,255,0,0,0,255,1,2,3,0]);const out=A.recolorEyes(pixels,[[0,2]],'green');assert.deepEqual([...out.slice(4)],[...pixels.slice(4)]);assert.notDeepEqual([...out.slice(0,3)],[...pixels.slice(0,3)]);assert.equal(out[3],255);assert.deepEqual([...A.recolorEyes(pixels,[],'green')],[...pixels]);});
test('appearance draft commits atomically only after successful persistence',()=>{const p={name:'Original',classId:'sword'},a={...A.defaults,gender:'feminino'};let written;const next=A.commit(p,a,n=>{written=JSON.parse(JSON.stringify(n));return true;});assert.equal(next.appearance96.gender,'feminino');assert.equal(written.appearance96.gender,'feminino');assert.equal(p.appearance96,undefined);assert.equal(A.commit(p,a,()=>false),null);assert.throws(()=>A.commit(p,a,()=>{throw Error('full');}));assert.equal(p.appearance96,undefined);});

test('persistent appearance projects to V6 while drafts preserve the saved equipment',()=>{
 const R=require('../player-v6-runtime.js'),p={appearance96:{...A.defaults,gender:'feminino',hairStyle:'hair-topknot',hairColor:'silver',eyeStyle:'face-almond',eyeColor:'amber',skinColor:'dark'},paperDollLook:{hair:'bald'},equipment:{weapon:{def:0}}};
 const before=JSON.stringify(p),prod=R.projectState(p);
 assert.equal(prod.selection.hair,'hair-topknot');assert.equal(prod.selection.face,'female-almond');assert.equal(prod.selection.weapon,'0');
 assert.deepEqual(prod.palettes.eyes,A.eyes.amber.ramp);assert.deepEqual(prod.palettes.skin,A.skins.dark.ramp);
 assert.equal(JSON.stringify(p),before);
});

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
