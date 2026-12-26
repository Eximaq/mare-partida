import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
const settle = async () => {
  for (let i = 0; i < 12; i++) await new Promise<void>((r) => setImmediate(r));
};
function page(authenticated = false, googleUrl = "") {
  const elements = new Map<string, any>(),
    paths: string[] = [],
    redirects: string[] = [],
    listeners: any = {};
  const get = (id: string) => {
    if (!elements.has(id))
      elements.set(id, {
        value: "",
        hidden: false,
        after(element: {id:string}) { elements.set(element.id, element); },
        textContent: "",
        addEventListener(n: string, fn: any) {
          listeners[id + ":" + n] = fn;
        },
      });
    return elements.get(id);
  };
  const requests: any[] = [];
  runInNewContext(
    readFileSync(
      new URL("../../apps/account-client/login.js", import.meta.url),
      "utf8",
    ),
    {
      document: { getElementById: get, querySelectorAll: () => [], createElement: () => get("google-login") },
      window: { addEventListener() {} },
      URL,
      AbortSignal,
      location: {
        href: "https://localhost:9443/online/",
        origin: "https://localhost:9443",
        assign: (path: string) => redirects.push(path),
        replace: (path: string) => redirects.push(path),
      },
      history: { replaceState() {} },
      fetch: async (path: string, o: any = {}) => {
        paths.push(path);
        requests.push({ path, ...o });
        if (path === "/v1/me")
          return authenticated
            ? Response.json({ character: { id: "fixture" } })
            : Response.json(
                { error: "authentication_required" },
                { status: 401 },
              );
        if (path === "/v1/auth/csrf")
          return Response.json({ csrfToken: "fixture" });
        if (path === "/v1/auth/google") return Response.json({url:googleUrl});
        if (path === "/v1/auth/login") {
          authenticated = true;
          return Response.json({ authenticated: true });
        }
        throw Error(path);
      },
      localStorage: {
        getItem() {
          assert.fail("login cannot read saves");
        },
        setItem() {
          assert.fail("login cannot write saves");
        },
      },
    },
  );
  return { get, listeners, paths, redirects, requests };
}
test("Google click sends no password and accepts only a Supabase authorization with this callback",async()=>{
  const good="https://demo.supabase.co/auth/v1/authorize?provider=google&redirect_to=https%3A%2F%2Flocalhost%3A9443%2Fv1%2Fauth%2Fcallback";
  for(const target of [good,"https://example.invalid/",good.replace("9443","7443")]){
    const p=page(false,target);
    await settle();
    p.get("password").value="not-for-google";
    p.listeners["google-login:click"]({preventDefault(){}});
    await settle();
    assert.equal(p.requests.at(-1).path,"/v1/auth/google");
    assert.equal(p.requests.at(-1).body,"{}");
    assert.deepEqual(p.redirects,target===good?[target]:[]);
  }
});
test("successful login goes directly to the original game with no extra account/gameplay panel", async () => {
  const p = page();
  await settle();
  p.get("email").value = "fixture@example.invalid";
  p.get("password").value = "Local test fixture";
  p.listeners["login-form:submit"]({
    preventDefault() {},
    submitter: p.get("login-submit"),
  });
  await settle();
  assert.deepEqual(p.redirects, ["/game"]);
  assert.equal(p.get("password").value, "");
  assert.ok(p.paths.includes("/v1/auth/login"));
  assert.ok(p.paths.every((path) => !path.includes("commands")));
});
test("an existing session goes directly to the game; normal entry contains no duplicate gameplay forms", async () => {
  const p = page(true);
  await settle();
  assert.deepEqual(p.redirects, ["/game"]);
  const html = readFileSync(
    new URL("../../apps/account-client/index.html", import.meta.url),
    "utf8",
  );
  for (const marker of [
    "inventory-form",
    "online-progress",
    "lobby-canvas",
    "attribute-form",
    "combat-attack",
  ])
    assert.equal(html.includes(marker), false, marker);
});

test("account entry serves the official logo and both community links before signing in", () => {
  const entry = new URL("../../apps/account-client/index.html", import.meta.url);
  const html = readFileSync(entry, "utf8");
  assert.match(html, /<img[^>]+src="\/assets\/ui\/entry\/logo-kaizoku-idle\.png"[^>]+alt="Kaizoku Idle"/);
  assert.ok(readFileSync(new URL("../../assets/ui/entry/logo-kaizoku-idle.png", entry)).length > 0);
  for (const href of ["https://discord.gg/uRnP79cp7h", "https://www.instagram.com/kaizokuidle2d"]) {
    assert.ok(html.includes('href="' + href + '"'), href);
  }
});
