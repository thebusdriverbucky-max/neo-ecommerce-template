import assert from "node:assert/strict";
import test from "node:test";
import { moduleLoader } from "./helpers/load-module";

const load = moduleLoader({});
const manual = load("lib/manual-order.ts");

const A = "product000000000000000000001";
const B = "product000000000000000000002";
const C = "product000000000000000000003";
const address = { firstName: "A", lastName: "B", email: "a@example.test", phone: "1", street: "S", city: "C", state: "", postalCode: "P", country: "DE" };
const input = (cart: string[]) => ({
  actor: { userId: null, guestEmail: "a@example.test" },
  idempotencyKey: "request_12345678",
  items: cart.map((productId) => ({ productId, quantity: 1 })),
  shippingAddress: address,
  now: new Date("2030-01-01T00:00:00Z"),
});

/** Records the order in which one transaction touches product rows. */
function recordingDb(options: { order?: Record<string, unknown>; failFirst?: Error } = {}) {
  const touched: string[] = [];
  let transactions = 0;
  const tx: any = {
    storeSettings: { findFirst: async () => ({ currency: "EUR", taxRate: 0, shippingCost: 0, freeShippingThreshold: null, enabledCountries: [] }) },
    product: {
      findMany: async ({ where }: any) => where.id.in.map((id: string) => ({ id, name: id, price: "10.00", stock: 5, isArchived: false })),
      updateMany: async ({ where }: any) => { touched.push(`reserve:${where.id}`); return { count: 1 }; },
      update: async ({ where }: any) => { touched.push(`return:${where.id}`); return {}; },
    },
    address: { create: async () => ({ id: "address-1" }) },
    discountCode: {
      findUnique: async () => ({ id: "discount-1", code: "SAVE", usageLimit: null }),
      updateMany: async () => { touched.push("discount"); return { count: 1 }; },
    },
    order: {
      findUnique: async ({ where }: any) => (where.id ? options.order : null),
      count: async () => 0,
      create: async ({ data }: any) => ({ id: "order-1", ...data, items: data.items.create }),
      updateMany: async () => ({ count: 1 }),
    },
  };
  const db = {
    ...tx,
    $transaction: async (run: (client: any) => Promise<unknown>) => {
      transactions += 1;
      if (transactions === 1 && options.failFirst) throw options.failFirst;
      return run(tx);
    },
  };
  return { db, touched, transactions: () => transactions };
}

const orderWith = (items: string[], extra: Record<string, unknown>) => ({
  id: "order-1", reservationExpiresAt: new Date("2030-01-08T00:00:00Z"), stockReleasedAt: null, reservationExpiredAt: null, discountCode: null, discountReleasedAt: null,
  items: items.map((productId) => ({ productId, quantity: 1, product: { name: productId } })), ...extra,
});

test("checkout takes stock in the same order whatever the cart looks like", async () => {
  // Two carts with the same products in opposite order would each hold one
  // product row and wait for the other: PostgreSQL cancels one of them.
  for (const cart of [[A, B, C], [C, B, A], [B, C, A]]) {
    const { db, touched } = recordingDb();
    await manual.createManualOrder(db, input(cart));
    assert.deepEqual(touched, [`reserve:${A}`, `reserve:${B}`, `reserve:${C}`]);
  }
});

test("cancelled and reopened orders touch products in the same order, after the discount", async () => {
  const cancelled = recordingDb({ order: orderWith([C, A, B], { status: "PENDING", discountCode: "SAVE" }) });
  await manual.transitionManualOrder(cancelled.db, { orderId: "order-1", nextStatus: "CANCELLED", adminUserId: "admin" });
  assert.deepEqual(cancelled.touched, ["discount", `return:${A}`, `return:${B}`, `return:${C}`]);

  const late = recordingDb({ order: orderWith([C, A, B], { status: "CANCELLED", reservationExpiredAt: new Date(), stockReleasedAt: new Date(), discountCode: "SAVE", discountReleasedAt: new Date() }) });
  await manual.transitionManualOrder(late.db, { orderId: "order-1", nextStatus: "CONFIRMED", adminUserId: "admin" });
  assert.deepEqual(late.touched, ["discount", `reserve:${A}`, `reserve:${B}`, `reserve:${C}`]);
});

test("a deadlock is retried, other errors are not", async () => {
  // Prisma has no code for a deadlock inside updateMany; the server code is in the message.
  const deadlock = new Error('ConnectorError(ConnectorError { kind: QueryError(PostgresError { code: "40P01", message: "deadlock detected" }) })');
  const retried = recordingDb({ failFirst: deadlock });
  assert.equal((await manual.createManualOrder(retried.db, input([A]))).orderId, "order-1");
  assert.equal(retried.transactions(), 2);

  const transition = recordingDb({ failFirst: deadlock, order: orderWith([A], { status: "PENDING" }) });
  await manual.transitionManualOrder(transition.db, { orderId: "order-1", nextStatus: "CANCELLED", adminUserId: "admin" });
  assert.equal(transition.transactions(), 2);

  const other = recordingDb({ failFirst: Object.assign(new Error("Transaction expired"), { code: "P2028" }) });
  await assert.rejects(() => manual.createManualOrder(other.db, input([A])), /expired/);
  assert.equal(other.transactions(), 1);
});
