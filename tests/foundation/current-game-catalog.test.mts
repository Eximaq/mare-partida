import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createHash } from "node:crypto";
import { getGameCatalog } from "../../apps/game-server/src/gameplay/catalog.js";
const require = createRequire(import.meta.url);
test("server and original browser rules expose preserved original definitions and append-only reward items in the exact catalog order", () => {
  const { create } = require("../../item-catalog.js");
  const forge = require("../../forge-system.js"),
    prison = require("../../prison-system.js"),
    haki = require("../../haki-system.js"),
    akuma = require("../../akuma-system.js");
  const c = create({
    forge,
    prison,
    haki,
    akuma,
    hakiProgression: require("../../haki-progression.js"),
  });
  const server = getGameCatalog();
  // Captured from unchanged main ebd793c before Coby was appended. Earlier
  // snapshots predate pearl-box icons (571e46d) and stacking (3d820c7).
  const previousRules = {
    // Contract XP boosts became non-negotiable after this historical snapshot.
    // Restore only that approved policy field; every persisted identity/stat is compared unchanged.
    items: c.items.slice(0,251).map((item:any,index:number)=>{
      const converted:Record<number,string>={62:'assets/akuma/kuku-icon',63:'assets/akuma/beri-icon',187:'assets/skins/visual-completo/zoro/icon-96',246:'assets/skins/visual-completo/luffy/icon'};
      if(converted[index]){
        assert.equal(item.icon_path,converted[index]+'.webp');
        return {...item,icon_path:converted[index]+'.png'};
      }
      if(![186,247,248].includes(index))return item;
      const {tradable,...historic}=item;
      return index===186?historic:{...historic,tradable}; // Shop spreads originally appended this key last.
    }),
    slots: server.slots,
    capacity: 120, // Reconstruct the historic snapshot before Utilities expanded the bag.
    healerWeaponIndex: c.healerWeaponIndex,
  };
  const previousRulesHash = "fbc444626872b8cac98651f494d920c47ab0ea46928c4baa8783cd6f41eed653";
  assert.equal(
    createHash("sha256").update(JSON.stringify(previousRules)).digest("hex"),
    previousRulesHash,
    "all 251 historical definitions remain identical at the original snapshot capacity",
  );
  assert.equal(server.items[187]?.id,"visual_completo_zoro");
  assert.equal(server.items[187]?.requiredClass,"sword");
  assert.equal(server.items.length, 283);
  assert.equal(server.items[246]?.id,"visual_completo_luffy");
  assert.equal(server.items[247]?.id,"kairoseki-xp-boost");
  assert.equal(server.items[248]?.id,"kairoseki-drop-boost");
  assert.equal(server.items[249]?.id,"change-class");
  assert.equal(server.items[250]?.id,"change-faction");
  assert.equal(server.items[251]?.id,"visual_completo_coby");
  assert.equal(server.items[252]?.id,"commander-coin");
  assert.equal(server.items[253]?.id,"reset-talents");
  assert.equal(server.items[254]?.id,"reset-attributes");
  assert.deepEqual(server.items.slice(255,261).map(item=>item.id),['laugh-tale-star','kairoseki-anchor','berry-box-small','berry-box-large','daily-equipment-box','daily-epic-equipment-box']);
  assert.equal(server.items[261]?.id,'transfer-medal');
  assert.deepEqual(server.items.slice(262,269).map(item=>item.id),['poneglyph-aurora','poneglyph-pluton','poneglyph-poseidon','poneglyph-justica-silenciada','poneglyph-almas-perdidas','poneglyph-correntes-partidas','poneglyph-vontade-herdada']);
  assert.deepEqual(server.items.slice(269,276).map(item=>item.id),['material-capsula-haki-ruivo','material-insignia-okama-kenpo','material-fragmento-tambor-divino','material-nucleo-energia-ciborgue','material-essencia-alma-errante','material-nucleo-magnetico','material-pena-fenix']);
  assert.equal(server.items[228]?.id,"sword-fragment-kibarachi");
  assert.equal(server.items[229]?.id,"legendary_weapon_fragment");
  assert.equal(server.items.filter(item=>item.kind==="sword-collection").length,16);
  assert.equal(server.items[186]?.kind,"xp-boost");
  assert.notEqual(server.rulesHash,previousRulesHash,'the appended cosmetic and Commander Coin change the complete authoritative catalog hash');
  assert.deepEqual(c.items.slice(103,109),require('../../boss-dungeon-system.js').fragments);
  assert.equal(server.items.filter((i) => i.type === "akuma_no_mi").length, 30);
  assert.equal(server.slots.length, 13);
  assert.equal(server.capacity, 250);
  assert.equal(server.healerWeaponIndex, 31);
  for (const [i, item] of server.items.entries()) {
    const { defIndex, ...definition } = item;
    assert.equal(defIndex, i);
    assert.deepEqual(definition, JSON.parse(JSON.stringify(c.items[i])));
  }
  assert.equal(server.items[0]!.name, "Espada de Ferro Salgado");
  assert.equal(server.items[6]!.name, "Casaco de Marinheiro");
});
test("server catalog is deeply immutable; client-supplied changes cannot rewrite authoritative values", () => {
  const c = getGameCatalog();
  assert.ok(Object.isFrozen(c));
  assert.ok(Object.isFrozen(c.items));
  assert.ok(Object.isFrozen(c.items[0]));
  assert.throws(() => {
    (c.items[0] as any).attack = 9999;
  }, TypeError);
  assert.equal(getGameCatalog().items[0]!.attack, 6);
});

test("beta pet fragments survive inventory validation and cannot be used by another character", async()=>{
  const {originalItemSchema}=await import("../../packages/shared/src/schemas/original-inventory.js");
  const {validateInventoryItem}=await import("../../apps/game-server/src/gameplay/inventory.js");
  const owner="30111111-1111-4111-8111-111111111111";
  const other="30222222-2222-4222-8222-222222222222";
  const species=["gonbe","karoo","kung_fu_dugong","salome","komachiyo","onimaru"];
  for(const [i,petSpecies] of species.entries()){
    const saved={id:"beta-"+i,def:276+i,petSpecies,materialId:"pet_fragment_"+petSpecies,binding:"character",boundToCharacter:owner,qty:20,locked:false,plus:0,level:1,obtainedAt:1};
    const item=originalItemSchema.parse(saved);
    assert.deepEqual(item,saved);
    assert.doesNotThrow(()=>validateInventoryItem(item,owner));
    assert.throws(()=>validateInventoryItem(item,other));
    assert.equal(originalItemSchema.safeParse({...saved,def:282}).success,false);
  }
});
