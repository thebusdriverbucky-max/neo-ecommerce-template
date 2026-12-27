import assert from "node:assert/strict";
import { afterEach, beforeEach, mock, test } from "node:test";
import { NextRequest } from "next/server";
import { moduleLoader } from "./helpers/load-module";

const PRODUCT = "neo-ecommerce-full";
const SECOND = 1_000;
const MINUTE = 60 * SECOND;
const yes = async () => Response.json({ valid: true, product: PRODUCT });
const no = async () => Response.json({ valid: false, reason: "revoked" });
const down = async () => { throw new TypeError("fetch failed"); };

const saved = { ...process.env };
const { fetch } = globalThis;
const { timeout } = AbortSignal;
beforeEach(() => mock.timers.enable({ apis: ["setTimeout", "Date"] }));
afterEach(() => {
  mock.timers.reset();
  Object.assign(globalThis, { fetch });
  Object.assign(AbortSignal, { timeout });
  for (const name of Object.keys(process.env)) if (!(name in saved)) delete process.env[name];
  Object.assign(process.env, saved);
});

/** Lets finished answers arrive; the clock stands still. */
const settle = () => new Promise((done) => setImmediate(done));

/** A freshly started store. `server` is what the license server does and can be replaced. */
function startStore(server: () => Promise<Response>, key = "my-key") {
  const store = {
    server,
    questions: [] as any[],
    background: [] as Promise<unknown>[],
    patience: 0,
    /** Opens a page: true = the store, false = "License Required", undefined = still waiting. */
    async visit() {
      let opened: boolean | undefined;
      void isLicensed((work: Promise<unknown>) => store.background.push(work)).then((answer: boolean) => { opened = answer; });
      await settle();
      return { get opened() { return opened; } };
    },
  };
  Object.assign(globalThis, { fetch: (url: string, init: any) => { store.questions.push({ url, ...JSON.parse(init.body) }); return store.server(); } });
  Object.assign(AbortSignal, { timeout: (ms: number) => { store.patience = ms; } });
  process.env.LICENSE_KEY = key;
  process.env.NEXT_PUBLIC_APP_URL = "https://www.client.test";
  const { isLicensed } = moduleLoader({})("lib/license.ts");
  return store;
}

test("without a key the store is closed and nobody is asked", async () => {
  for (const key of ["", "  "]) {
    const store = startStore(yes, key);
    assert.equal((await store.visit()).opened, false);
    assert.equal(store.questions.length, 0);
  }
});

test("a good license is asked about once an hour, and nobody waits for the renewal", async () => {
  const store = startStore(yes);
  assert.equal((await store.visit()).opened, true);
  assert.deepEqual(store.questions, [{ url: "https://license-server-phi-eight.vercel.app/api/validate", key: "my-key", product: PRODUCT, domain: "https://www.client.test" }]);

  mock.timers.tick(59 * MINUTE);
  await store.visit();
  assert.equal(store.questions.length, 1);

  mock.timers.tick(MINUTE);
  store.server = () => new Promise(() => {});
  assert.equal((await store.visit()).opened, true);
  assert.equal((await store.visit()).opened, true);
  assert.equal(store.questions.length, 2, "two visitors share one question");
});

test("a revoked license closes the store within the hour, a returned one opens it within a minute", async () => {
  const store = startStore(yes);
  await store.visit();
  store.server = no;
  mock.timers.tick(60 * MINUTE);
  await store.visit();
  assert.equal((await store.visit()).opened, false);

  store.server = yes;
  assert.equal((await store.visit()).opened, false);
  mock.timers.tick(MINUTE);
  assert.equal((await store.visit()).opened, true);
});

test("an outage does not close a paid store, and the next question comes five minutes later", async () => {
  for (const outage of [
    down,
    async () => Response.json({ valid: false, error: "database" }, { status: 503 }),
    async () => new Response("<html>Not found</html>", { status: 404 }),
    async () => Response.json({ error: "too many requests" }, { status: 429 }),
  ]) {
    const store = startStore(outage);
    assert.equal((await store.visit()).opened, true);
    mock.timers.tick(5 * MINUTE - 1);
    assert.equal((await store.visit()).opened, true);
    assert.equal(store.questions.length, 1);
    mock.timers.tick(1);
    await store.visit();
    assert.equal(store.questions.length, 2);
  }
});

test("an outage does not open a revoked store", async () => {
  const store = startStore(no);
  assert.equal((await store.visit()).opened, false);
  store.server = down;
  for (let minute = 0; minute < 10; minute++) {
    mock.timers.tick(MINUTE);
    assert.equal((await store.visit()).opened, false);
  }
});

test("a slow server costs a visitor three seconds at most, and its late answer counts", async () => {
  let answer = (_: Response) => {};
  const store = startStore(() => new Promise((done) => { answer = done; }));
  const visitor = await store.visit();
  mock.timers.tick(3 * SECOND - 1);
  await settle();
  assert.equal(visitor.opened, undefined, "still waiting");
  mock.timers.tick(1);
  await settle();
  assert.equal(visitor.opened, true);

  // After a quiet night the server itself needs three seconds to wake up.
  assert.ok(store.patience >= 10 * SECOND);
  assert.equal(store.background.length, 1, "the question goes on after the page has been sent");
  answer(await no());
  await settle();
  assert.equal((await store.visit()).opened, false);
  assert.equal(store.questions.length, 1);
});

test("middleware: only the admin gets into /admin, on the very first visit as well, and no license closes everything but the exceptions", async () => {
  Object.assign(process.env, { LICENSE_KEY: "my-key", NEXTAUTH_SECRET: "test-secret-at-least-32-characters-long" });
  let server = yes;
  Object.assign(globalThis, { fetch: () => server() });
  const { default: middleware, config } = await import("../middleware");
  assert.equal(config.runtime, "nodejs", "the Edge runtime would forget the answer");
  const open = async (path: string) => {
    const response: Response = await middleware(new NextRequest(`http://localhost:3000${path}`), { waitUntil() {} } as any);
    return new URL(response.headers.get("location") ?? path, "http://localhost:3000").pathname;
  };
  assert.equal(await open("/admin/orders"), "/login");
  assert.equal(await open("/products"), "/products");

  server = no;
  mock.timers.tick(60 * MINUTE);
  await open("/");
  await settle();
  for (const path of ["/", "/products", "/admin", "/api/orders", "/license-required-not"]) assert.equal(await open(path), "/license-required", path);
  for (const path of ["/license-required", "/api/auth/session", "/api/stripe/webhooks"]) assert.equal(await open(path), path);
});
