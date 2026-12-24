import assert from "node:assert/strict";
import test, { beforeEach, mock } from "node:test";
import { moduleLoader } from "./helpers/load-module";

beforeEach(() => {
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
});

function limiter(mocks: Record<string, unknown> = {}) {
  const load = moduleLoader({ "./redis": { redis: null }, "@upstash/ratelimit": { Ratelimit: class {} }, ...mocks });
  const { checkRateLimit } = load("lib/rate-limit.ts");
  const allowed = async (visitor: string, type: string) => (await checkRateLimit(visitor, type)).success as boolean;
  return { checkRateLimit, allowed };
}

test("limits work without Upstash, separately for every visitor", async () => {
  const { allowed } = limiter();
  for (let attempt = 1; attempt <= 5; attempt++) assert.equal(await allowed("203.0.113.1", "auth"), true);
  assert.equal(await allowed("203.0.113.1", "auth"), false);
  assert.equal(await allowed("203.0.113.2", "auth"), true);
});

test("a limit ends with its time window", async () => {
  mock.timers.enable({ apis: ["Date"], now: 1_000_000 });
  try {
    const { allowed } = limiter();
    for (let attempt = 1; attempt <= 5; attempt++) await allowed("203.0.113.1", "auth");
    assert.equal(await allowed("203.0.113.1", "auth"), false);
    mock.timers.tick(60_000);
    assert.equal(await allowed("203.0.113.1", "auth"), true);
  } finally {
    mock.timers.reset();
  }
});

test("visitors without a known address do not lock each other out, but a flood is stopped", async () => {
  const { allowed } = limiter();
  for (let visitor = 1; visitor <= 100; visitor++) assert.equal(await allowed("anonymous", "auth"), true, `sign-up ${visitor}`);
  assert.equal(await allowed("anonymous", "auth"), false);
});

test("on an unknown host one visitor cannot lock the others out, and made-up addresses win nothing", async () => {
  const { allowed } = limiter();
  for (let attempt = 1; attempt <= 5; attempt++) assert.equal(await allowed("unverified:203.0.113.1", "auth"), true);
  assert.equal(await allowed("unverified:203.0.113.1", "auth"), false);
  assert.equal(await allowed("unverified:203.0.113.2", "auth"), true);

  let accepted = 6;
  for (let forged = 0; forged < 500; forged++) if (await allowed(`unverified:2001:db8:0:${forged}::/64`, "auth")) accepted += 1;
  assert.equal(accepted, 100, "as many as from visitors without any address");
});

test("the larger shared allowance also applies with Upstash", async () => {
  process.env.UPSTASH_REDIS_REST_URL = "https://redis.example.test";
  process.env.UPSTASH_REDIS_REST_TOKEN = "token";
  const { checkRateLimit } = limiter({
    "./redis": { redis: {} },
    "@upstash/ratelimit": { Ratelimit: class {
      static slidingWindow(limit: number, window: string) { return { limit, window }; }
      constructor(private options: { limiter: { limit: number; window: string } }) {}
      async limit() { return { success: true, remaining: 1, reset: 0, limit: this.options.limiter }; }
    } },
  });
  assert.deepEqual((await checkRateLimit("203.0.113.1", "auth")).limit, { limit: 5, window: "60000 ms" });
  assert.deepEqual((await checkRateLimit("anonymous", "auth")).limit, { limit: 100, window: "60000 ms" });
});

test("a crowd never turns a new visitor away, and one kind of request cannot reset another", async () => {
  const { checkRateLimit, allowed } = limiter();
  for (let attempt = 1; attempt <= 5; attempt++) await allowed("203.0.113.1", "auth");

  for (let visitor = 0; visitor < 10_050; visitor++) {
    const result = await checkRateLimit(`visitor-${visitor}`, "contact");
    if (!result.success) assert.fail(`visitor ${visitor} was refused: ${JSON.stringify(result)}`);
  }

  assert.equal(await allowed("203.0.113.1", "auth"), false);
});
