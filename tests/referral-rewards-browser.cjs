'use strict';
// Runs the production referral panel with only the authenticated transport replaced.
// No live account, referral, purchase or reward is touched.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
const source=fs.readFileSync(path.join(root,'apps/account-client/game-ui.js'),'utf8');
const start=source.indexOf('  function mountReferrals('),end=source.indexOf('  function mountBetaAnnouncement(',start);
assert(start>=0&&end>start);
const panel=source.slice(start,end);
const css=['ui-tokens.css','ui-components.css','apps/account-client/game.css'].map(file=>fs.readFileSync(path.join(root,file),'utf8')).join('\n');

(async()=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:['--no-sandbox']});
  try{
    for(const viewport of [{width:1365,height:900},{width:390,height:844}]){
      const page=await browser.newPage({viewport});const errors=[];page.on('pageerror',error=>errors.push(error.message));
      await page.setContent('<!doctype html><html lang="pt-BR"><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>'+css+'</style></head><body><div id="dock"></div></body></html>');
      await page.addScriptTag({content:'const root=globalThis,labels={};'+panel});
      async function mount(failAt=null,hold=true){
        await page.evaluate(({failAt,hold})=>{
          window.disposeReferrals?.();
          window.referralState={registered:20,qualified:20,claimed:[],link:'https://example.invalid/referral'};
          window.referralCalls=[];
          window.referralClient={available:true,controlled:true,busy:false,pending:null,data:{character:{id:'self'}},subscribe(){return ()=>{};},
            async api(){return structuredClone(referralState);},
            async command(action,payload){
              if(action!=='referral.claim')throw new Error('Unexpected command '+action);
              referralCalls.push(payload.milestone);
              if(hold&&referralCalls.length===1)await new Promise(resolve=>window.releaseReferral=resolve);
              if(payload.milestone===failAt)throw new Error('Connection failed');
              if(referralState.claimed.includes(payload.milestone))throw new Error('Duplicate reward');
              referralState.claimed.push(payload.milestone);
            }};
          window.disposeReferrals=mountReferrals(document.querySelector('#dock'),null,referralClient);
        },{failAt,hold});
        await page.locator('#referralToggle').click();
      }
      await mount();
      assert.equal(await page.locator('[data-referral-claim-all]').count(),1,'the panel must offer one batch action for its unlocked milestones');
      await page.locator('[data-referral-claim-all]').click();
      assert.deepEqual(await page.evaluate(()=>referralCalls),[5]);
      assert.equal(await page.locator('[data-referral-claim-all]').isDisabled(),true);
      await page.evaluate(()=>{document.querySelector('[data-referral-claim-all]').click();document.querySelector('[data-reward="10"] button').click();releaseReferral();});
      await page.waitForFunction(()=>referralState.claimed.length===3&&document.querySelector('[data-referral-claim-all]').disabled);
      assert.deepEqual(await page.evaluate(()=>referralCalls),[5,10,20]);
      assert.equal(await page.locator('.referral-rewards .reward-pending-dot:visible').count(),0);
      assert.equal(await page.locator('[data-referral-view="links"] .reward-pending-dot:visible').count(),0);
      await mount(10,false);await page.locator('[data-referral-claim-all]').click();
      await page.waitForFunction(()=>document.querySelector('.referral-status').textContent.includes('Não foi possível'));
      assert.deepEqual(await page.evaluate(()=>referralCalls),[5,10]);
      assert.deepEqual(await page.evaluate(()=>referralState.claimed),[5]);
      assert.equal(await page.locator('.referral-rewards .reward-pending-dot:visible').count(),2);
      const rect=await page.locator('[data-referral-claim-all]').boundingBox();assert(rect.x>=0&&rect.x+rect.width<=viewport.width+1);
      await mount();await page.locator('[data-referral-claim-all]').click();
      await page.evaluate(()=>{referralClient.data.character.id='other';releaseReferral();});
      await page.waitForFunction(()=>!document.querySelector('[data-referral-claim-all]').textContent.includes('Resgatando'));
      assert.deepEqual(await page.evaluate(()=>referralCalls),[5],'changing characters stops the remaining queue');
      assert.deepEqual(errors,[]);await page.evaluate(()=>disposeReferrals());await page.close();
    }
    process.stdout.write('Referral rewards: desktop/mobile batch, duplicate click, failure and identity change passed.\n');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
