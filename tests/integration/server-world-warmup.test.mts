import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { EventEmitter, once } from "node:events";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { createServer, type AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { authDatabase } from "./auth-support.mjs";

const root = fileURLToPath(new URL("../../", import.meta.url));
type Log = { event: string; evaluations?: number; maps?: number; message?: string };

async function startMain(databaseUrl: string, authenticated: boolean, failCatalog = false) {
  const reservation = createServer().listen(0, "127.0.0.1");
  await once(reservation, "listening");
  const port = (reservation.address() as AddressInfo).port;
  await new Promise<void>((resolve) => reservation.close(() => resolve()));
  const directory = await mkdtemp(join(tmpdir(), "mare-world-startup-"));
  const preload = join(directory, "observe.cjs");
  // Observe the real catalog and real workers in the HTTP process. Workers use
  // execArgv: [], so their separate module caches cannot satisfy this contract.
  await writeFile(preload, [
    "const catalog = require(" + JSON.stringify(join(root, "world-catalog.cjs")) + ");",
    "const vm = require('node:vm'), threads = require('node:worker_threads');",
    "const emit = value => console.log(JSON.stringify(value));",
    "const scripts = new Set(catalog.scripts), run = vm.runInContext, load = catalog.load;",
    "let evaluations = 0;",
    "vm.runInContext = function(...args) { if (scripts.has(args[2]?.filename)) evaluations++; return Reflect.apply(run, this, args); };",
    "catalog.load = function(...args) {",
    "  const before = evaluations;",
    ...(failCatalog ? [
      "  emit({event:'audit_catalog_failure'});",
      "  throw Error('private-fixture-catalog-failure');",
    ] : [
      "  const result = Reflect.apply(load, this, args);",
      "  emit({event:'audit_catalog_load',evaluations:evaluations-before,maps:Object.keys(result.maps).length});",
      "  return result;",
    ]),
    "};",
    "const Worker = threads.Worker;",
    "threads.Worker = class extends Worker { constructor(...args) { emit({event:'audit_simulation_start'}); super(...args); } };",
    "require('node:module').syncBuiltinESMExports();",
  ].join("\n"));
  const child = spawn(process.execPath, ["--require", preload, join(root, "apps/game-server/dist/main.js")], {
    cwd: root,
    stdio: ["ignore", "pipe", "pipe", "ipc"],
    env: {
      NODE_ENV: "test", HOST: "127.0.0.1", PORT: String(port),
      DATABASE_URL: databaseUrl, AUTH_ENABLED: String(authenticated),
      AUTH_PUBLIC_ORIGIN: "https://localhost:9443",
      SUPABASE_URL: "https://fixture.supabase.co",
      SUPABASE_PUBLISHABLE_KEY: "sb_publishable_disposable_fixture_only",
      AUTH_ENCRYPTION_KEY: Buffer.alloc(32, 9).toString("base64"),
      SESSION_ABSOLUTE_SECONDS: "3600", SESSION_IDLE_SECONDS: "300", PROVIDER_RECHECK_SECONDS: "60",
      SIMULATION_SOLO_WORKERS: "1", SIMULATION_PARTY_WORKERS: "1",
      ...(process.env.SystemRoot ? { SystemRoot: process.env.SystemRoot } : {}),
    },
  });
  const changed = new EventEmitter(), logs: Log[] = [];
  let stdout = "", stderr = "", closed = false, exitCode: number | null = null, spawnError: Error | undefined;
  child.stdout!.setEncoding("utf8").on("data", (chunk: string) => {
    stdout += chunk;
    let at: number;
    while ((at = stdout.indexOf("\n")) !== -1) {
      const line = stdout.slice(0, at); stdout = stdout.slice(at + 1);
      try { logs.push(JSON.parse(line) as Log); } catch { /* Only structured lifecycle events are relevant. */ }
    }
    changed.emit("change");
  });
  child.stderr!.setEncoding("utf8").on("data", (chunk: string) => { stderr += chunk; });
  child.once("error", (error) => { spawnError = error; changed.emit("change"); });
  child.once("close", (code) => { closed = true; exitCode = code; changed.emit("change"); });
  function waitFor(predicate: () => boolean) {
    return new Promise<void>((resolve, reject) => {
      const finish = (error?: Error) => { clearTimeout(deadline); changed.off("change", check); error ? reject(error) : resolve(); };
      const check = () => {
        if (spawnError) finish(spawnError);
        else if (predicate()) finish();
      };
      const deadline = setTimeout(() => finish(Error("Main process did not reach the expected lifecycle event: " + JSON.stringify(logs) + stderr)), 40000);
      changed.on("change", check); check();
    });
  }
  return {
    logs,
    base: "http://127.0.0.1:" + port,
    get exitCode() { return exitCode; },
    get stderr() { return stderr; },
    async started() { await waitFor(() => closed || logs.some((entry) => entry.event === "listening")); },
    async exited() { await waitFor(() => closed); },
    async waitForLoad() { await waitFor(() => closed || logs.filter((entry) => entry.event === "audit_catalog_load").length > 1); },
    async close() {
      if (!closed) {
        if (child.connected && logs.some((entry) => entry.event === "listening")) child.send("local-stop");
        else child.kill("SIGTERM");
        const force = setTimeout(() => child.kill("SIGKILL"), 12000);
        try { await waitFor(() => closed); } finally { clearTimeout(force); }
      }
      await rm(directory, { recursive: true, force: true });
    },
  };
}

test("authenticated startup warms the HTTP catalog before workers, readiness and the first operator state", async () =>
  authDatabase(async ({ pool, service }) => {
    const login = await service.login("world-warmup@example.invalid", "fixture");
    const character = await service.createCharacter(login.token, { name: "Warmup", classId: "sword", factionId: "pirate" });
    const account = (await service.me(login.token)).account.id;
    await pool.query("INSERT INTO mare_game.weekly_boss_operators(account_id,slot) VALUES($1,1)", [account]);
    const main = await startMain(pool.options.connectionString!, true);
    try {
      await main.started();
      const warm = main.logs.findIndex((entry) => entry.event === "audit_catalog_load");
      const workers = main.logs.findIndex((entry) => entry.event === "audit_simulation_start");
      const listening = main.logs.findIndex((entry) => entry.event === "listening");
      assert(warm >= 0, "the HTTP process must load the real catalog before accepting its first player");
      assert(warm < workers && workers < listening, "catalog preparation must finish before simulations start and HTTP listens");
      assert(main.logs[warm]!.evaluations! > 0, "startup must evaluate the canonical map sources in this process");
      assert(main.logs[warm]!.maps! > 1, "startup prepares the actual world catalog");
      const ready = await fetch(main.base + "/health/ready");
      assert.equal(ready.status, 200); assert.deepEqual(await ready.json(), { status: "ready" });
      const headers = { cookie: "__Host-mare_session=" + login.token };
      const me = await fetch(main.base + "/v1/me", { headers });
      assert.equal(me.status, 200); assert.equal((await me.json()).character.id, character.id);
      const response = await fetch(main.base + "/v1/characters/" + character.id + "/online-state", { headers });
      assert.equal(response.status, 200);
      assert.equal((await response.json()).weeklyBoss.canManage, true);
      await main.waitForLoad();
      const reads = main.logs.slice(listening + 1).filter((entry) => entry.event === "audit_catalog_load");
      assert(reads.length > 0, "the operator's first state consumes the warmed canonical catalog");
      assert(reads.every((entry) => entry.evaluations === 0), "serving the first state must reuse the HTTP cache without evaluating maps again");
    } finally { await main.close(); }
  }));

test("catalog preparation failure aborts authenticated startup without starting workers or publishing readiness", async () =>
  authDatabase(async ({ pool }) => {
    const main = await startMain(pool.options.connectionString!, true, true);
    try {
      await main.started();
      assert.equal(main.logs.some((entry) => entry.event === "listening"), false, "failed catalog preparation must not open the HTTP port");
      await main.exited();
      assert.equal(main.exitCode, 1);
      assert.equal(main.logs.filter((entry) => entry.event === "audit_catalog_failure").length, 1);
      assert.equal(main.logs.some((entry) => entry.event === "audit_simulation_start"), false);
      const errors = main.stderr.trim().split("\n").filter(Boolean).map((line) => JSON.parse(line) as Log);
      assert.deepEqual(errors, [{ event: "startup_failed", message: "Check local configuration and port availability." }]);
      await assert.rejects(fetch(main.base + "/health/ready", { signal: AbortSignal.timeout(1000) }));
    } finally { await main.close(); }
  }));

test("foundation mode remains ready without loading the authenticated game catalog", async () =>
  authDatabase(async ({ pool }) => {
    const main = await startMain(pool.options.connectionString!, false, true);
    try {
      await main.started();
      assert(main.logs.some((entry) => entry.event === "listening"));
      const response = await fetch(main.base + "/health/ready");
      assert.equal(response.status, 200); assert.deepEqual(await response.json(), { status: "ready" });
      assert.equal(main.logs.some((entry) => entry.event.startsWith("audit_")), false);
    } finally { await main.close(); }
  }));
