import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {characterCommandSchema,preferencesSchema} from '@mare/shared';

const {validIntent}=createRequire(import.meta.url)('../../apps/account-client/game-session.js');
const envelope={requestId:randomUUID(),expectedVersion:0,control:{epoch:1,token:'x'.repeat(43)}};

test('the three free profile banners pass the command boundary and persist with other preferences',()=>{
 for(const profileBanner of ['ocean','ember','forest']){
  const payload={profileBanner};
  assert.equal(characterCommandSchema.safeParse({...envelope,action:'profile.preferences',payload}).success,true,profileBanner+' is a valid cosmetic choice');
  assert.equal(validIntent('profile.preferences',payload),true,profileBanner+' reaches the server through the browser command queue');
  assert.deepEqual(preferencesSchema.parse({hideItems:true,hideHeadgear:false,healThreshold:.7,profileBanner}),{hideItems:true,hideHeadgear:false,healThreshold:.7,profileBanner});
 }
 assert.deepEqual(preferencesSchema.parse({hideItems:false,hideHeadgear:false,healThreshold:.7}),{hideItems:false,hideHeadgear:false,healThreshold:.7},'older profiles do not require a migration or rewritten preferences');
});

test('profile banners reject arbitrary URLs, colors and authority fields at both command boundaries',()=>{
 for(const profileBanner of ['',null,3,'#ff0000','red','https://example.invalid/banner.png','ocean;url(secret)']){
  const payload={profileBanner};
  assert.equal(characterCommandSchema.safeParse({...envelope,action:'profile.preferences',payload}).success,false);
  assert.equal(validIntent('profile.preferences',payload),false);
 }
 for(const key of ['ownerId','characterId','titles','power','gold','bannerUrl']){
  const payload={profileBanner:'ocean',[key]:'forged'};
  assert.equal(characterCommandSchema.safeParse({...envelope,action:'profile.preferences',payload}).success,false);
  assert.equal(validIntent('profile.preferences',payload),false);
 }
});
