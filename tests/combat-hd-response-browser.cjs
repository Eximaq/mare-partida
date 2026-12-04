'use strict';
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

const url = process.env.MARE_TEST_URL;
if (!url) throw Error('Set MARE_TEST_URL to the local game preview.');
const narrow = process.env.MARE_NARROW === '1';
const only = process.env.MARE_SCENARIO;
const viewport = narrow ? { width: 393, height: 852 } : { width: 1366, height: 768 };

const gameHook = `
  const actionPaints=[];
  const drawQA=lobby96.draw;
  lobby96.draw=function(ctx,player,options){
    const result=drawQA(ctx,player,options);
    if(options.worldView&&options.timing?.locked){
      actionPaints.push({action:options.action,at:performance.now(),shown:lobby96.worldVisual()?.displayed});
    }
    return result;
  };
  window.__responseQA={
    start(area){
      game=createGame('Auditoria','gunner');game.level=35;
      if(area==='swamp'){
        const fruit=itemDefs.find(d=>d.fruitId==='akuma_mera_mera');
        game.equipment.akuma_no_mi=newItem(fruit);
      }
      startGame();game.area=area;enterHunt();autoPlay=false;autoSkills=false;
    },
    placeTarget(){
      const nav=navigator(),{x:sx,y:sy}=activeMap().spawn;
      for(let y=sy-192;y<sy+192;y+=16)for(let x=sx-192;x<sx+192;x+=16){
        const p={x,y},q={x:x+80,y};
        if(!nav.walkable(x,y)||!nav.walkable(q.x,q.y)||!combatLine(p,q))continue;
        Object.assign(world.hero,p,{direction:'right',walking:0});
        const m={...monsterTypes.cesar,...q,id:99101,type:'cesar',area:game.area,district:MareHunt.sectors(game.area)[0].id,level:1,alive:true,hp:1e6,maxHP:1e6,defense:0,magicDefense:0,attack:0,attackClock:1e9,speed:0,patrolClock:1e9,aggro:0,anchorX:q.x,anchorY:q.y};
        world.mobs=[m];world.target=m;world.spawnClock=1e9;Math.random=()=>.01;return;
      }
      throw Error('No walkable firing lane');
    },
    attack(){return heroAttack(world.target);},
    skill(){return useSkill(0,true);},
    fruit(){void useFruitSkill(true,'1');},
    actionPaints,
    async swap(){
      const items=[113,114].map(def=>newItem(itemDefs[def]));
      game.inventory.push(...items);
      for(const index of [0,1,0,1]){await equipItem(items[index].id);await new Promise(r=>setTimeout(r,80));}
    },
    snapshot(){
      const art=lobby96.worldVisual();
      const shown=art?.displayed;
      const equipped=shown&&JSON.parse(JSON.parse(shown.key)[0])[4];
      return {map:mapArtState(),locked:actionLocked(),fruit:!!fruitPunchPose(),pose:basicAttackPose()?.action||classCombatController()?.snapshot().action,
        progress:basicAttackPose()?.progress??classCombatController()?.snapshot().progress,hp:world.target?.hp,dir:world.hero.direction,
        weapon:game.equipment.weapon.def,exact:art?.displayed?.exact,drawn:art?.displayed?.action,weaponless:shown?.weaponless,shownWeapon:equipped?.find(([slot])=>slot==='weapon')?.[1]};
    }
  };
`;

async function run(browser, scenario) {
  const context = await browser.newContext({ viewport, serviceWorkers: 'block' });
  const page = await context.newPage();
  const errors = [], bad = [];
  page.on('response',r=>{if(r.status()>=400)bad.push(new URL(r.url()).pathname);});
  page.on('pageerror', error => errors.push(error.message));
  try {
    await page.addInitScript(() => {
      window.__held = new Set();
      window.__release = {};
      window.__conchasPNG = 0;
      window.__conchasBitmaps = 0;
      const bitmap = window.createImageBitmap;
      window.createImageBitmap = function (...args) {
        if (new Error().stack.includes('/conchas/world.js')) window.__conchasBitmaps++;
        return bitmap.apply(this, args);
      };
      const encode = HTMLCanvasElement.prototype.toDataURL;
      HTMLCanvasElement.prototype.toDataURL = function (...args) {
        if (new Error().stack.includes('/conchas/world.js')) window.__conchasPNG++;
        return encode.apply(this, args);
      };
      window.__holdResponsePose = (action, direction) => {
        if (direction !== 'east' || !['attack', 'attack-unarmed'].includes(action)) return;
        if (!window.__release[action]) {
          let release;
          const waiting = new Promise(resolve => { release = resolve; });
          window.__release[action] = { waiting, release };
        }
        window.__held.add(action);
        return window.__release[action].waiting;
      };
    });
    await page.route('**/api/**', route => route.fulfill({ status: 404, body: '{}' }));
    await page.route('**/game.js*', async route => {
      const response = await route.fetch();
      const source = await response.text();
      assert(source.includes('  window.__mareDiagnostics='));
      await route.fulfill({ response, body: source.replace('  window.__mareDiagnostics=', gameHook + '  window.__mareDiagnostics=') });
    });
    await page.route('**/paper-doll-96-lobby.js*', async route => {
      const response = await route.fetch(), source = await response.text();
      const marker = 'bundle=await nativeHD.prepareConfiguration([pose],';
      assert(source.includes(marker));
      await route.fulfill({ response, body: source.replace(marker, "await window.__holdResponsePose(options.action,options.direction); signal.throwIfAborted();" + marker) });
    });
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__responseQA);
    await page.evaluate(area => __responseQA.start(area), scenario === 'basic' ? 'beach' : 'swamp');
    await page.waitForFunction(() => __responseQA.snapshot().map === 'ready', null, { timeout: 45000 });
    if (scenario === 'terrain') {
      assert.equal(await page.evaluate(() => __conchasPNG), 0, 'live Conchas uses asynchronous encoding for its immutable layers');
      assert.equal(await page.evaluate(() => __conchasBitmaps), 1, 'the animated water is prepared once before rendering');
      return;
    }
    await page.evaluate(() => __responseQA.placeTarget());
    if (scenario === 'swap') {
      await page.evaluate(() => __responseQA.swap());
      const inspected = await page.waitForFunction(() => {
        const p=__responseQA.snapshot();return p.exact&&p.shownWeapon===114;
      }, null, {timeout:45000});
      assert(await inspected.jsonValue());
      await page.waitForTimeout(350);
      assert.equal(await page.evaluate(() => __responseQA.snapshot().shownWeapon),114);
    } else if (scenario === 'basic') {
      const result = await page.evaluate(() => {
        const at = performance.now();
        const accepted = __responseQA.attack();
        return { at, acceptedMs:performance.now()-at, accepted, second: __responseQA.attack(), pose: __responseQA.snapshot().pose };
      });
      assert.equal(result.accepted, true, 'a legal attack starts while the exact HD pose is held');
      assert.equal(result.second, false, 'the same action lock still excludes a duplicate');
      assert.equal(result.pose, 'attack');
      const painted = await page.waitForFunction(() => __responseQA.actionPaints[0]?.at);
      console.log('Ação aceita em '+result.acceptedMs.toFixed(1)+' ms e apresentada no canvas em '+((await painted.jsonValue())-result.at).toFixed(1)+' ms com a pose exata retida.');
      await page.waitForFunction(() => __responseQA.snapshot().hp < 1e6, null, { timeout: 7000 });
      await page.waitForFunction(() => !__responseQA.snapshot().locked);
      assert.equal(await page.evaluate(() => __responseQA.skill()), true, 'class skill can start before its HD pose completes');
    } else {
      assert(await page.evaluate(() => { __responseQA.fruit(); return __responseQA.snapshot().fruit; }), 'the fruit windup starts while the source is held');
      await page.waitForFunction(() => !__responseQA.snapshot().fruit, null, { timeout: 7000 });
      const fruitFrames = await page.evaluate(() => __responseQA.actionPaints.filter(frame=>frame.action==='attack-unarmed'));
      assert(fruitFrames.length>0, 'the fruit action reaches the draw loop');
      assert(fruitFrames.every(frame=>!frame.shown||frame.shown.weaponless), 'an armed pose cannot replace a fruit punch');
      assert.equal(await page.evaluate(() => __responseQA.snapshot().weapon), 4);
      assert.equal(await page.evaluate(() => __responseQA.skill()), true, 'weapon ownership and class abilities resume with the fruit equipped');
    }
    await page.evaluate(() => {
      for (const action of ['attack','attack-unarmed']) {
        if (window.__release[action]) window.__release[action].release();
        else window.__release[action] = { waiting: Promise.resolve(), release() {} };
      }
    });
    await page.waitForFunction(() => !__responseQA.snapshot().locked, null, { timeout: 7000 });
    if (scenario === 'fruit') await page.waitForFunction(() => {
      const p=__responseQA.snapshot();return p.exact&&p.shownWeapon===4&&!p.weaponless;
    }, null, {timeout:45000});
    if (process.env.MARE_EVIDENCE_DIR) await page.screenshot({ path: require('node:path').join(process.env.MARE_EVIDENCE_DIR, scenario + (narrow ? '-mobile' : '') + '.png') });
    assert.deepEqual(errors, []);
  } catch (error) {
    console.error({errors,bad:bad.slice(0,20),snapshot:await page.evaluate(()=>({loading:document.querySelector('#worldLoading').dataset.state,error:MareEastBlueLiving.get(__mareDiagnostics().map.id).snapshot?.(),map:__mareDiagnostics().map})).catch(()=>null)});
    throw error;
  } finally {
    await context.close();
  }
}
(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH });
  try {
    for (const scenario of only ? [only] : ['basic', 'fruit', 'terrain', 'swap']) {
      await run(browser, scenario);
      console.log(scenario + ' passed');
    }
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
