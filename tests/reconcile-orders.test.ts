import assert from "node:assert/strict";
import test, { mock } from "node:test";
import { Prisma } from "@prisma/client";
import { moduleLoader } from "./helpers/load-module";

process.env.CRON_SECRET = "cron-secret-for-tests-cron-secret-for-tests";
process.env.STRIPE_DEPLOYMENT_ID = "store-test";

const HOUR = 60 * 60 * 1000;
const START = Date.parse("2026-12-20T04:00:00Z");

type SessionState = "open" | "paid" | "expired" | "missing";
type FakeOrder = { id: string; createdAt: Date; status: string; stripeCheckoutSessionId: string | null; stripePaymentIntentId: string | null; total: string; currency: string };

function setup(options: { onRetrieve?: () => void } = {}) {
  const orders: FakeOrder[] = [];
  const sessions: any[] = [];

  const addSession = (id: string, orderId: string, createdAt: number, state: Exclude<SessionState, "missing">, deploymentId = "store-test") => sessions.push({
    id, created: Math.floor(createdAt / 1000), status: state === "paid" ? "complete" : state, payment_status: state === "paid" ? "paid" : "unpaid",
    payment_intent: state === "paid" ? `pi_${orderId}` : null, amount_total: 1000, currency: "usd", metadata: { orderId, deploymentId },
  });
  const addOrder = (id: string, ageHours: number, state?: SessionState) => {
    const createdAt = START - ageHours * HOUR;
    const sessionId = state ? `cs_${id}` : null;
    orders.push({ id, createdAt: new Date(createdAt), status: "PENDING", stripeCheckoutSessionId: sessionId, stripePaymentIntentId: null, total: "10.00", currency: "USD" });
    if (sessionId && state && state !== "missing") addSession(sessionId, id, createdAt + 1000, state);
  };

  const stripe = { checkout: { sessions: {
    retrieve: async (id: string) => {
      options.onRetrieve?.();
      const session = sessions.find((candidate) => candidate.id === id);
      if (!session) throw Object.assign(new Error("No such checkout.session"), { code: "resource_missing" });
      return session;
    },
    // Like the SDK: a promise of the first page that can also be iterated.
    list: ({ limit, created, starting_after }: any) => {
      const found = sessions
        .filter((session) => session.created >= created.gte && session.created <= (created.lte ?? Infinity))
        .sort((a, b) => b.created - a.created);
      const from = starting_after ? found.findIndex((session) => session.id === starting_after) + 1 : 0;
      return Object.assign(Promise.resolve({ data: found.slice(from, from + limit), has_more: found.length > from + limit }), {
        async *[Symbol.asyncIterator]() { yield* found; },
      });
    },
  } } };

  const isAfter = (order: FakeOrder, where: any) =>
    order.createdAt < where.createdAt.lt
    && (!where.OR || order.createdAt < where.OR[0].createdAt.lt || (+order.createdAt === +where.OR[1].createdAt && order.id < where.OR[1].id.lt));
  const db = { order: {
    findMany: async ({ where, orderBy, take }: any) => {
      const newestFirst = JSON.stringify(orderBy).includes("desc");
      return orders
        .filter((order) => order.status === where.status && isAfter(order, where))
        .sort((a, b) => (newestFirst ? -1 : 1) * (+a.createdAt - +b.createdAt || (a.id < b.id ? -1 : 1)))
        .slice(0, take)
        .map((order) => ({ ...order }));
    },
    updateMany: async ({ where, data }: any) => { Object.assign(orders.find((order) => order.id === where.id)!, data); return { count: 1 }; },
  } };
  const settle = (id: string, status: string) => { orders.find((order) => order.id === id)!.status = status; };

  const { GET } = moduleLoader({
    "@prisma/client": { Prisma },
    "@/lib/db": { db },
    "@/lib/stripe": { stripe },
    "@/lib/order-confirmation": {
      confirmOrder: async (id: string) => settle(id, "CONFIRMED"),
      handleOrderCancellation: async (id: string) => (settle(id, "CANCELLED"), true),
    },
    "@/lib/store-settings": { getStoreSettings: async () => null },
    "@/lib/logger": { logger: { info() {}, warn() {}, error() {} } },
  })("app/api/cron/reconcile-orders/route.ts");

  const run = async () => {
    const response: Response = await GET(new Request("https://store.test/api/cron/reconcile-orders", {
      headers: { authorization: `Bearer ${process.env.CRON_SECRET}` },
    }));
    assert.equal(response.status, 200);
    return response.json();
  };
  const status = (id: string) => orders.find((order) => order.id === id)!.status;
  return { addOrder, addSession, run, status, orders };
}

async function at(now: number, body: () => Promise<void>) {
  mock.timers.enable({ apis: ["Date"], now });
  try { await body(); } finally { mock.timers.reset(); }
}

test("orders that fail on every run do not hold up the orders behind them", () => at(START, async () => {
  const store = setup();
  for (let index = 0; index < 120; index++) store.addOrder(`stuck-${index}`, 72, "missing");
  store.addOrder("abandoned", 48, "expired");
  store.addOrder("paid", 24, "paid");
  store.addOrder("paying", 1, "open");

  const summary = await store.run();

  assert.equal(store.status("paid"), "CONFIRMED");
  assert.equal(store.status("abandoned"), "CANCELLED");
  assert.equal(store.status("paying"), "PENDING");
  assert.equal(store.status("stuck-0"), "PENDING", "an error at Stripe is no proof that nobody paid");
  assert.equal(summary.failed, 120);
}));

test("one run resolves more than a hundred abandoned orders, each of them once", () => at(START, async () => {
  const store = setup();
  // Several orders share one second, as in a busy hour.
  for (let index = 0; index < 250; index++) store.addOrder(`order-${index}`, 24 + (index % 3), "expired");
  const summary = await store.run();
  assert.equal(store.orders.filter((order) => order.status === "CANCELLED").length, 250);
  assert.deepEqual([summary.scanned, summary.cancelled], [250, 250]);
}));

test("an order without a session is closed no matter how much the store has sold since", () => at(START, async () => {
  const store = setup();
  store.addOrder("no-session", 48);
  store.addOrder("recorded-too-late", 47);
  store.addSession("cs_unrecorded", "recorded-too-late", START - 47 * HOUR + 20_000, "paid");
  store.addOrder("just-placed", 0.5);
  for (let index = 0; index < 1100; index++) store.addSession(`cs_other_${index}`, `other-${index}`, START - 40 * HOUR + index * 1000, "paid");

  await store.run();

  assert.equal(store.status("no-session"), "CANCELLED");
  assert.equal(store.status("recorded-too-late"), "CONFIRMED");
  assert.equal(store.orders.find((order) => order.id === "recorded-too-late")!.stripeCheckoutSessionId, "cs_unrecorded");
  assert.equal(store.status("just-placed"), "PENDING");
}));

test("a run stops in time and the next one continues with the rest", () => at(START, async () => {
  const store = setup({ onRetrieve: () => mock.timers.tick(1000) });
  for (let index = 0; index < 60; index++) store.addOrder(`order-${index}`, 24 + index, "expired");

  const first = await store.run();
  assert.equal(first.finished, false);
  assert.ok(first.cancelled >= 45 && first.cancelled < 60, `cancelled ${first.cancelled}`);

  const second = await store.run();
  assert.equal(second.finished, true);
  assert.equal(store.orders.filter((order) => order.status === "CANCELLED").length, 60);
}));
