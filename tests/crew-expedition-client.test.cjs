"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const {once} = require("node:events");
const {createSession, validIntent} = require("../apps/account-client/game-session.js");
const {crewExpeditionPayloadSchema, crewSupplyPayload} = require("../packages/shared/src/schemas/crew.ts");

const characterId = "11111111-1111-4111-8111-111111111111";
const encounterId = "22222222-2222-4222-8222-222222222222";
const requestId = "33333333-3333-4333-8333-333333333333";
const pendingKey = "mare-game-pending-v1";
const expedition = (command) => ({op: "advance", encounterId, command});
const schemaFor = action => action === "crew.expedition" ? crewExpeditionPayloadSchema : crewSupplyPayload;
const allowedCommands = [
  {type: "auto", enabled: true}, {type: "auto", enabled: false},
  {type: "target"}, {type: "move", x: 0, y: 4096}, {type: "move", x: 125.5, y: 400},
  {type: "skill", index: 0}, {type: "skill", index: 1},
  {type: "fruit", key: "1"}, {type: "fruit", key: "2"}, {type: "fruit", key: "3"},
  {type: "haki"}, {type: "haki-toggle", branch: "armament"}, {type: "haki-toggle", branch: "observation"},
  {type: "transform", enabled: true}, {type: "transform", enabled: false},
  {type: "potion", kind: "health"}, {type: "potion", kind: "mana"},
];
const accepted = [
  ["crew.expedition", {op: "begin"}],
  ["crew.expedition", {op: "advance", encounterId}],
  ["crew.expedition", expedition(undefined)],
  ["crew.expedition", {op: "leave", encounterId}],
  ...allowedCommands.map(command => ["crew.expedition", expedition(command)]),
  ["crew.buy-supply", {itemId: "laugh-tale-star"}],
  ["crew.buy-supply", {itemId: "kairoseki-anchor"}],
];
const malformedCommands = [
  null, [], "target", {}, {type: "attack"}, {type: "auto"}, {type: "auto", enabled: 1},
  {type: "move", x: -1, y: 0}, {type: "move", x: 0, y: 4096.1},
  {type: "move", x: NaN, y: 0}, {type: "move", x: Infinity, y: 0},
  {type: "move", x: "0", y: 0}, {type: "move", x: 0},
  {type: "skill", index: -1}, {type: "skill", index: 2}, {type: "skill", index: "1"},
  {type: "fruit", key: 1}, {type: "fruit", key: "4"},
  {type: "haki-toggle", branch: "conqueror"}, {type: "transform", enabled: "true"},
  {type: "potion", kind: "gold"},
  ...allowedCommands.map(command => ({...command, damage: 9999999})),
];
const rejected = [
  ...[null, [], "begin", {}, {op: "claim"}, {op: "begin", encounterId},
    {op: "begin", command: {type: "target"}}, {op: "advance"}, {op: "leave"},
    {op: "leave", encounterId, command: {type: "target"}},
    {op: "advance", encounterId: "-".repeat(36)},
    {op: "advance", encounterId: "22222222-2222-0222-8222-222222222222"},
    {op: "advance", encounterId: "22222222-2222-4222-2222-222222222222"},
  ].map(payload => ["crew.expedition", payload]),
  ...malformedCommands.map(command => ["crew.expedition", expedition(command)]),
  ...accepted.map(([action, payload]) => [action, {...payload, coins: 8}]),
  ...[{}, {itemId: "fragment"}, {itemId: "laugh-tale-star", quantity: 50},
    {itemId: "kairoseki-anchor", price: 0}, {itemId: "laugh-tale-star", remaining: 50},
  ].map(payload => ["crew.buy-supply", payload]),
];

function memoryStorage(saved) {
  const values = new Map(saved ? [[pendingKey, JSON.stringify(saved)]] : []);
  return {getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)), removeItem: key => values.delete(key)};
}

// Only the HTTP server is a fixture. Validation, serialization, CSRF, control,
// command completion, online-state refresh and pending recovery use the real client.
async function fixture(t, {saved, recordedReceipt} = {}) {
  const storage = memoryStorage(saved), requests = [], writes = [], receipts = new Map();
  let version = 7, serial = 0, newlyApplied = 0;
  let crewExpedition = {status: "ready", canEnter: true, run: null};
  if (recordedReceipt) {
    receipts.set(saved.requestId, recordedReceipt);
    crewExpedition = recordedReceipt.crewExpedition;
  }
  const server = http.createServer(async (req, res) => {
    let text = "";
    for await (const chunk of req) text += chunk;
    const body = text ? JSON.parse(text) : undefined;
    requests.push({path: req.url, method: req.method, body, headers: req.headers});
    let data, status = 200;
    if (req.url === "/v1/me") data = {character: {id: characterId, classId: "sword", name: "Luffy"}};
    else if (req.url === `/v1/characters/${characterId}/online-state`) data = {
      state: {characterId, version, level: 10, gold: "0", experience: "0"}, crewExpedition,
    };
    else if (req.url === "/v1/auth/csrf") data = {csrfToken: "fixture-csrf"};
    else if (req.url === `/v1/characters/${characterId}/control`) data = {epoch: 2, token: "fixture-control"};
    else if (req.url === `/v1/characters/${characterId}/commands`) {
      writes.push(body);
      const parsed = schemaFor(body.action).safeParse(body.payload);
      if (!parsed.success) {status = 400; data = {error: "invalid_payload"};}
      else if (receipts.has(body.requestId)) data = receipts.get(body.requestId);
      else {
        newlyApplied++; version++;
        crewExpedition = {status: body.payload.op === "leave" ? "finished" : "active",
          canEnter: false, run: {id: encounterId, damage: 120}};
        data = {requestId: body.requestId, action: body.action, crewExpedition};
        receipts.set(body.requestId, data);
      }
    } else {status = 404; data = {error: "not_found"};}
    res.writeHead(status, {"content-type": "application/json"});
    res.end(JSON.stringify(data));
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise(resolve => {server.close(resolve); server.closeAllConnections();}));
  const session = createSession({storage,
    fetch: (path, options) => fetch(`http://127.0.0.1:${server.address().port}${path}`, options),
    uuid: () => `44444444-4444-4444-8444-${String(++serial).padStart(12, "0")}`,
  });
  return {session, storage, requests, writes, get newlyApplied() {return newlyApplied;}};
}

function settled(session) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {unsubscribe(); reject(new Error("pending recovery timed out"));}, 2500);
    const check = () => {if (!session.pending && !session.busy) {clearTimeout(timer); unsubscribe(); resolve();}};
    const unsubscribe = session.subscribe(check);
    check();
  });
}

test("crew intents accept the full server contract and reject client authority", () => {
  for (const [action, payload] of accepted) {
    assert.equal(schemaFor(action).safeParse(payload).success, true, JSON.stringify(payload));
    assert.equal(validIntent(action, payload), true, `${action} ${JSON.stringify(payload)}`);
  }
  for (const [action, payload] of rejected) {
    assert.equal(schemaFor(action).safeParse(payload).success, false, JSON.stringify(payload));
    assert.equal(validIntent(action, payload), false, `${action} ${JSON.stringify(payload)}`);
  }
});

test("real session command sends begin, all controls, leave and both supplies over HTTP", async t => {
  const f = await fixture(t);
  await f.session.load(); await f.session.acquire();
  for (const [action, payload] of accepted) {
    const expectedVersion = f.session.data.online.state.version;
    const receipt = await f.session.command(action, payload);
    const sent = f.writes.at(-1);
    assert.equal(sent.action, action);
    assert.deepEqual(sent.payload, JSON.parse(JSON.stringify(payload)));
    assert.equal(sent.expectedVersion, expectedVersion);
    assert.deepEqual(sent.control, {epoch: 2, token: "fixture-control"});
    assert.equal(receipt.requestId, sent.requestId);
    assert.deepEqual(f.session.data.online.crewExpedition, receipt.crewExpedition);
    assert.equal(f.session.pending, null);
    assert.equal(f.storage.getItem(pendingKey), null);
  }
  assert.equal(f.writes.length, accepted.length);
  assert.equal(new Set(f.writes.map(w => w.requestId)).size, accepted.length);
  assert.ok(f.requests.filter(r => r.path.endsWith("/commands")).every(r => r.headers["x-csrf-token"] === "fixture-csrf"));
});

test("real session rejects malformed or forged crew payloads before any HTTP write", async t => {
  const f = await fixture(t);
  await f.session.load(); await f.session.acquire();
  const reads = f.requests.length;
  for (const [action, payload] of rejected) {
    await assert.rejects(f.session.command(action, payload), {code: "invalid_intent"});
    assert.equal(f.session.pending, null);
    assert.equal(f.storage.getItem(pendingKey), null);
  }
  assert.equal(f.writes.length, 0);
  assert.equal(f.requests.length, reads);
});

test("reload replays uncertain crew receipts with the original request identity", async t => {
  for (const [action, payload] of [accepted[0], accepted[1], accepted[3], ...accepted.slice(-2)]) {
    await t.test(`${action} ${payload.op || payload.itemId}`, async t => {
      const saved = {characterId, requestId, expectedVersion: 6, action, payload};
      const recordedReceipt = {requestId, action, crewExpedition: {
        status: payload.op === "leave" ? "finished" : "active", canEnter: false,
        run: {id: encounterId, damage: 120, coins: 2, materials: 1},
      }};
      const f = await fixture(t, {saved, recordedReceipt});
      await f.session.load();
      assert.deepEqual(f.session.pending, saved, "pending intent must survive validation on reload");
      assert.equal(f.storage.getItem(pendingKey), JSON.stringify(saved));
      await settled(f.session);
      assert.equal(f.writes.length, 1);
      assert.deepEqual(f.writes[0], {requestId, expectedVersion: 6, action, payload,
        control: {epoch: 2, token: "fixture-control"}});
      assert.equal(f.newlyApplied, 0, "recovery sends the recorded request, not a fresh operation");
      assert.deepEqual(f.session.data.online.crewExpedition, recordedReceipt.crewExpedition);
      assert.equal(f.storage.getItem(pendingKey), null);
      assert.equal(f.session.takeRecoveryError(), null);
    });
  }
});

test("reload drops a saved crew intent with client-authored reward fields", async t => {
  const f = await fixture(t, {saved: {characterId, requestId, expectedVersion: 6,
    action: "crew.expedition", payload: {op: "begin", coins: 8, materials: 10}}});
  await f.session.load();
  assert.equal(f.session.pending, null);
  assert.equal(f.storage.getItem(pendingKey), null);
  assert.equal(f.writes.length, 0);
});
