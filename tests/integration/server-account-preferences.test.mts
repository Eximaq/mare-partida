import assert from "node:assert/strict";
import { once } from "node:events";
import { copyFile, mkdtemp, readdir, rm } from "node:fs/promises";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { createAuthHandler } from "../../apps/game-server/src/auth/routes.js";
import { createHttpServer } from "../../apps/game-server/src/http.js";
import { authDatabase } from "./auth-support.mjs";

test("account preferences persist across sessions, merge independently and reject writes from another account", async () =>
  authDatabase(async ({ service, vault }) => {
    const first = await service.login("preferences@example.invalid", "fixture");
    const anotherDevice = await service.login("preferences@example.invalid", "fixture");
    const otherAccount = await service.login("other@example.invalid", "fixture");
    const origin = "https://localhost:9443";
    const server = createHttpServer({
      isReady: async () => true,
      handle: createAuthHandler({ service, vault, origin, cookieSeconds: 3600 }),
    });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const base = "http://127.0.0.1:" + (server.address() as AddressInfo).port;
    const get = async (token: string) =>
      (await fetch(base + "/v1/me", { headers: { cookie: "__Host-mare_session=" + token } })).json();
    const save = (token: string, body: unknown, csrf = true) =>
      fetch(base + "/v1/me/preferences", {
        method: "POST",
        headers: {
          cookie: "__Host-mare_session=" + token, origin,
          "content-type": "application/json", ...(csrf ? { "x-csrf-token": vault.csrf(token) } : {}),
        },
        body: JSON.stringify(body),
      });
    try {
      const me = await get(first.token);
      const accountId = me.account.id;
      assert.equal(me.preferences, null);
      assert.equal((await save(first.token, { accountId, patch: {}, initial: { muted: true } })).status, 200);
      const writes = await Promise.all([
        save(first.token, { accountId, patch: { volume: .25 } }),
        save(anotherDevice.token, { accountId, patch: { density: "compact" }, initial: { muted: false } }),
      ]);
      assert.deepEqual(writes.map(response => response.status), [200, 200]);
      const preferences = { muted: true, volume: .25, density: "compact" };
      assert.deepEqual((await get(anotherDevice.token)).preferences, preferences);
      assert.equal((await save(otherAccount.token, { accountId, patch: { muted: false } })).status, 403);
      assert.equal((await save(first.token, { accountId, patch: { muted: false } }, false)).status, 403);
      assert.equal((await save(first.token, { accountId, patch: { berry: 500 } })).status, 400);
      assert.deepEqual((await get(first.token)).preferences, preferences);
      assert.equal((await get(otherAccount.token)).preferences, null);
    } finally {
      await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    }
  }));

test("a session on the schema before preferences can still read its character", async () => {
  const path = await mkdtemp(join(tmpdir(), "mare-before-preferences-"));
  const migrations = new URL("../../apps/game-server/migrations/", import.meta.url);
  try {
    for (const file of await readdir(migrations)) {
      if (file.endsWith(".sql") && file < "0137_account_preferences.sql") {
        await copyFile(new URL(file, migrations), join(path, file));
      }
    }
    await authDatabase(async ({ service }) => {
      const login = await service.login("existing@example.invalid", "fixture");
      const character = await service.createCharacter(login.token, {
        name: "Veterano", classId: "sword", factionId: "pirate",
      });
      const me = await service.me(login.token);
      assert.equal(me.character?.id, character.id);
      assert.equal(Object.hasOwn(me, "preferences"), false);
    }, path);
  } finally {
    await rm(path, { recursive: true, force: true });
  }
});
