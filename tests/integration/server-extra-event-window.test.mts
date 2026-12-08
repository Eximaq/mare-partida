import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { authDatabase } from "./auth-support.mjs";
import { activateExtraEvent, readEventWindow } from "../../apps/game-server/src/characters/extra-event-window.js";
import { readEventAnnouncements } from "../../apps/game-server/src/characters/event-announcements.js";

test("staff event windows announce independently and preserve scheduled editions",()=>authDatabase(async ({pool})=>{
  const now=new Date("2026-12-08T14:00:00.000Z");
  const client=await pool.connect();
  try {
    const requestId=randomUUID();
    await client.query("BEGIN");
    await activateExtraEvent(client,"god-valley",requestId,now);
    await activateExtraEvent(client,"kingdom-war",randomUUID(),now);
    await client.query("COMMIT");
    const valley=await readEventWindow(client,"god-valley",now.getTime());
    const war=await readEventWindow(client,"kingdom-war",now.getTime());
    assert.equal(valley.registrationOpensAt,now.getTime());
    assert.equal(war.prepare,now.getTime());
    assert.notEqual(valley.id,"god-valley:2026-12-08");
    const announcement=await readEventAnnouncements(client,now);
    assert.equal(announcement.badges.godValley,1);
    assert.equal(announcement.badges.kingdomWar,1);
    await assert.rejects(activateExtraEvent(client,"god-valley",randomUUID(),now),{code:"event_window_unavailable"});
    const later=new Date(valley.endsAt+60_000);
    assert.equal((await readEventWindow(client,"god-valley",later.getTime())).id,"god-valley:2026-12-08");
    const future=new Date(war.finish+60_000);
    assert.notEqual((await readEventWindow(client,"kingdom-war",future.getTime())).id,war.id);
    const scheduled=new Date("2026-12-12T17:00:00Z");
    await assert.rejects(activateExtraEvent(client,"kingdom-war",randomUUID(),scheduled),{code:"event_window_unavailable"});
  } finally { await client.query("ROLLBACK");client.release(); }
}));
