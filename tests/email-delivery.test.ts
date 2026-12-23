import assert from "node:assert/strict";
import test, { mock } from "node:test";
import { moduleLoader } from "./helpers/load-module";

type Answer = { data?: { id: string }; error?: { name: string; message: string } };
type Attempt = { to: string; idempotencyKey?: string };

const busy: Answer = { error: { name: "rate_limit_exceeded", message: "Too many requests" } };
const accepted: Answer = { data: { id: "email-1" } };

/** Loads lib/email.ts with a provider that gives these answers in turn, then keeps accepting. */
function setup(answers: Array<Answer | "silence">) {
  process.env.RESEND_API_KEY = "re_test";
  process.env.ADMIN_EMAIL = "owner@example.test";
  const attempts: Attempt[] = [];
  const errors: Array<Record<string, unknown>> = [];
  const email = moduleLoader({
    "@/lib/db": { db: {} },
    "./logger": { logger: { info() {}, warn() {}, error: (message: string, context: object) => { errors.push({ message, ...context }); } } },
    resend: { Resend: class {
      emails = { send: (payload: { to: string }, options?: { idempotencyKey?: string }) => {
        attempts.push({ to: payload.to, idempotencyKey: options?.idempotencyKey });
        const answer = answers.shift() ?? accepted;
        return answer === "silence" ? new Promise(() => {}) : Promise.resolve(answer);
      } };
    } },
  })("lib/email.ts");
  return { email, attempts, errors };
}

/** Lets the waiting time pass at once and reports how long it would have been. */
async function waitFor(work: () => Promise<unknown>) {
  const quiet = [mock.method(console, "error", () => {}), mock.method(console, "log", () => {})];
  mock.timers.enable({ apis: ["setTimeout"] });
  try {
    let done = false;
    let seconds = 0;
    const promise = work().finally(() => { done = true; });
    for (; !done && seconds < 120; seconds += 0.1) {
      await new Promise((resolve) => setImmediate(resolve));
      if (!done) mock.timers.tick(100);
    }
    assert.ok(done, "still waiting after two minutes");
    return { result: await promise, seconds };
  } finally {
    mock.timers.reset();
    for (const method of quiet) method.mock.restore();
  }
}

const message = { to: "buyer@example.test", subject: "Hello", html: "<p>Hello</p>" };
const order = {
  id: "order-1", orderNumber: "#2026-0001", userId: "user-1", guestEmail: null, user: { email: "buyer@example.test" }, currency: "USD",
  subtotal: "10.00", discountAmount: "0", discountCode: null, shippingCost: "0", tax: "0", total: "10.00", shippingAddress: null,
  createdAt: new Date("2026-12-23T10:00:00Z"), items: [{ quantity: 1, price: "10.00", product: { name: "Mug" } }],
};

test("an email refused in a busy moment is sent again, and never delivered twice", async () => {
  const { email, attempts } = setup([busy, busy]);

  const { result } = await waitFor(() => email.sendEmail(message));

  assert.deepEqual(result, { id: "email-1" });
  assert.equal(attempts.length, 3);
  assert.ok(attempts[0].idempotencyKey);
  assert.equal(new Set(attempts.map((attempt) => attempt.idempotencyKey)).size, 1, "attempts share a key, so Resend can tell them apart from new emails");

  await waitFor(() => email.sendEmail(message));
  assert.notEqual(attempts[3].idempotencyKey, attempts[0].idempotencyKey);
});

test("nobody waits long for an email provider that is down or silent", async () => {
  const refused = setup(Array(20).fill(busy));
  const first = await waitFor(() => refused.email.sendEmail(message));
  assert.equal(first.result, null);
  assert.ok(first.seconds < 5, `${first.seconds} s`);

  const silent = setup(Array(20).fill("silence"));
  const second = await waitFor(() => silent.email.sendOrderPlacedEmails(order, null));
  assert.ok(second.seconds < 6, `${second.seconds} s for both order emails`);
});

test("a used-up daily limit is not asked again, and the log names the order", async () => {
  const quota: Answer = { error: { name: "daily_quota_exceeded", message: "Daily limit reached" } };
  const { email, attempts, errors } = setup([quota, quota]);

  await waitFor(() => email.sendOrderPlacedEmails(order, null));

  assert.deepEqual(attempts.map((attempt) => attempt.to).sort(), ["buyer@example.test", "owner@example.test"]);
  const lost = errors.filter((entry) => entry.message === "Order email was not sent");
  assert.deepEqual(lost.map((entry) => [entry.orderId, entry.email]).sort(), [
    ["order-1", "customer confirmation"],
    ["order-1", "new order notification"],
  ]);
});
