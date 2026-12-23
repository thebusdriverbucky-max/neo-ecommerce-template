import assert from "node:assert/strict";
import test from "node:test";
import { Prisma } from "@prisma/client";
import { moduleLoader } from "./helpers/load-module";
import { createFakeOrdersDb, cuid } from "./helpers/fake-orders-db";

process.env.STRIPE_DEPLOYMENT_ID = "store-test";
process.env.NEXT_PUBLIC_APP_URL = "https://shop.example.com";
process.env.GUEST_ORDER_TOKEN_SECRET = "test-guest-secret-test-guest-secret-0123456789";

const A = cuid("product-a");
const B = cuid("product-b");
const C = cuid("product-c");
const address = {
  firstName: "Ada", lastName: "Lovelace", email: "ada@example.com", phone: "+49 30 123456",
  street: "Main street 1", city: "Berlin", state: "", postalCode: "10115", country: "DE",
};

function setup(orders: Array<Record<string, unknown>> = [], items: Array<Record<string, unknown>> = []) {
  const { db, state } = createFakeOrdersDb({
    settings: { currency: "USD", taxRate: 0, shippingCost: 0, freeShippingThreshold: 500, enabledCountries: [] },
    products: [A, B, C].map((id) => ({ id, name: id, price: new Prisma.Decimal("20.00"), stock: 10, isArchived: false, image: "https://example.com/p.png" })),
    orders,
    items,
  });
  const load = moduleLoader({
    "@/lib/db": { db, withDbRetry: (operation: () => Promise<unknown>) => operation() },
    "@/lib/auth": { auth: async () => null },
    "@/lib/stripe": { stripe: { checkout: { sessions: { create: async () => ({ id: "cs_1", url: "https://checkout.stripe.test/pay", payment_intent: null }) } } } },
    "@/lib/logger": { logger: { info() {}, warn() {}, error() {} } },
    "@/lib/email": { sendOrderPlacedEmails: async () => {}, sendPaidCancelledOrderAlert: async () => {} },
    "@/lib/inventory-alerts": { notifyLowStock: async () => {}, rearmLowStockAlerts: async () => {} },
    "@/lib/rate-limit": { checkRateLimit: async () => ({ success: true, remaining: 1, limit: 1, reset: 0 }) },
    "@prisma/client": { Prisma },
  });
  return { state, load };
}

test("checkout takes stock in the same order whatever the cart looks like", async () => {
  // Two carts with the same products in opposite order would each hold one
  // product row and wait for the other: PostgreSQL cancels one of them.
  for (const cart of [[A, B, C], [C, B, A], [B, C, A]]) {
    const { state, load } = setup();
    const { createOrderCheckout } = load("lib/create-order-checkout.ts");
    const response = await createOrderCheckout(new Request("http://localhost/api/orders", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ total: 60, guestEmail: "ada@example.com", shippingAddress: address, items: cart.map((productId) => ({ productId, quantity: 1, price: 20 })) }),
    }));
    assert.equal(response.status, 200);
    assert.deepEqual(state.events, [`reserve:${A}`, `reserve:${B}`, `reserve:${C}`]);
  }
});

test("a cancelled order returns stock in the same order", async () => {
  const orderId = cuid("order-1");
  const { state, load } = setup(
    [{ id: orderId, status: "PENDING", total: new Prisma.Decimal("60.00"), currency: "USD" }],
    [C, A, B].map((productId, index) => ({ id: cuid(`item-${index}`), orderId, productId, quantity: 1, price: 20 })),
  );
  const { handleOrderCancellation } = load("lib/order-confirmation.ts");
  assert.equal(await handleOrderCancellation(orderId), true);
  assert.deepEqual(state.events, [`restock:${A}`, `restock:${B}`, `restock:${C}`]);
});

test("a deadlock reported by PostgreSQL is retried, other database errors are not", async () => {
  const { isDeadlockError } = moduleLoader({})("lib/stock-locking.ts");
  // Prisma has no code for a deadlock inside updateMany; the server code is in the message.
  assert.equal(isDeadlockError(new Error('ConnectorError(ConnectorError { kind: QueryError(PostgresError { code: "40P01", message: "deadlock detected" }) })')), true);
  assert.equal(isDeadlockError(Object.assign(new Error("Transaction failed due to a write conflict or a deadlock"), { code: "P2034" })), true);
  assert.equal(isDeadlockError(Object.assign(new Error("Unique constraint failed"), { code: "P2002" })), false);
  assert.equal(isDeadlockError(null), false);
});
