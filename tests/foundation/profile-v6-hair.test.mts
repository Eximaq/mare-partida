import test from 'node:test';
import assert from 'node:assert/strict';
import {appearanceSchema} from '../../packages/shared/src/schemas/profile.js';

test('profile payloads accept the approved female styles and round-trip earlier hair IDs',()=>{
  for(const hairStyle of ['female-bob','female-ponytail','female-wavy','female-braid','hair-ponytail','hair-long','original','none']){
    const appearance={version:1,gender:'feminino',hairStyle,hairColor:'blue',eyeStyle:'face-almond',eyeColor:'green',skinStyle:'natural',skinColor:'brown'};
    const result=appearanceSchema.safeParse(appearance);
    assert.equal(result.success,true,hairStyle);
    if(result.success)assert.deepEqual(result.data,appearance);
  }
  const unknown={version:1,gender:'feminino',hairStyle:'unregistered-hair',hairColor:'blue',eyeStyle:'face-almond',eyeColor:'green',skinStyle:'natural',skinColor:'brown'};
  assert.equal(appearanceSchema.safeParse(unknown).success,false);
});
