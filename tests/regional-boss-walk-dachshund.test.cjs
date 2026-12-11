'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, name));
const facing = ['south','north','east','west'];
const dogId = 'akuma_inu_dachshund';

test('regional walk uses six authored poses with one 900 ms cycle and no per-frame scale', () => {
  const bossDir = 'assets/regional-bosses-hd';
  for (const id of ['benn-beckman','bon-clay','enel','franky','brook','eustass-kid','marco']) {
    const atlas = JSON.parse(read(`${bossDir}/${id}.json`));
    const {walk} = atlas;
    assert.deepEqual(walk.frames, [0,1,2,3,4,5]);
    assert.equal(walk.durations_ms.reduce((a, b) => a+b, 0), 900);
    assert.equal(walk.loop, true);
    assert.equal(new Set(walk.ratios).size, 1, 'one scale for all directions and frames');
    assert.deepEqual(atlas.actions.caminhada, [1,walk.frames,walk.durations_ms]);
    assert.equal(walk.rects.length, 6);
    const sheet = read(`${bossDir}/${walk.image}`);
    assert.equal(sheet.toString('ascii', 8, 12), 'WEBP');
    assert.equal(sheet.toString('ascii', 12, 16), 'VP8L');
    const bits = sheet.readUInt32LE(21);
    const sw = 1 + (bits & 0x3fff), sh = 1 + ((bits >>> 14) & 0x3fff);
    for (const row of walk.rects) {
      assert.equal(row.length, 4);
      for (const r of row) {
        assert.ok(r.x>=0 && r.y>=0 && r.x+r.w<=sw && r.y+r.h<=sh);
        assert.ok(r.px>=0 && r.px<=r.w && r.py===r.h);
      }
    }
  }
});

test('Dachshund replacement loads through the actual renderer and retains the logical hit clock', () => {
  class FileImage {
    set src(file) {
      const bytes = read(file);
      assert.equal(bytes.toString('ascii',12,16), 'IHDR');
      this.complete = true;
      this.naturalWidth = bytes.readUInt32BE(16);
      this.naturalHeight = bytes.readUInt32BE(20);
      this.name = file;
    }
  }
  const ctx = vm.createContext({Image:FileImage, console, Date, MareZoanArt:{draw(){},status(){},attackTiming(){}}});
  for (const f of ['sprite-combat-v2-data.js','sprite-combat-v2.js']) vm.runInContext(read(f).toString('utf8'),ctx,{filename:f});
  const actor = ctx.MareSpriteCombatV2Data.inu;
  const draw = ctx.MareZoanArt.draw;
  const draws = [];
  const c = {save(){},restore(){},drawImage(...a){draws.push(a)}};
  assert.equal(Object.keys(actor.clips.idle).length, 8);
  for (const d of Object.keys(actor.clips.idle)) assert.equal(draw(c,dogId,300,300,{action:'idle',direction:d}),true);
  for (const d of facing) {
    const timing = ctx.MareZoanArt.attackTiming(dogId,d);
    assert.equal(timing.frames,9); assert.equal(timing.fps,12); assert.equal(timing.impact_frame,4);
    draws.length=0;
    for (const action of ['idle','walk','run','hurt','attack']) {
      for (let t=0;t<28;t++) {
        assert.equal(draw(c,dogId,300,300,{action,direction:d,scale:74/48,time:t/24,progress:action==='attack'?4/9:null,hitRatio:action==='attack'?4/9:null}),true);
        const result=draws.at(-1);
        const suffix = action==='attack' && d==='north' ? '-north-rev2.png' : `-${d}.png`;
        assert.ok(result[0].name.endsWith(suffix),result[0].name);
        if (action==='attack') assert.equal(result[1],19*192,'hit uses the authored contact pose');
      }
    }
    assert.equal(new Set(draws.map(a=>a.slice(5,9).join(','))).size,1,'invariant screen rectangle, anchor and scale across actions');
  }
});
