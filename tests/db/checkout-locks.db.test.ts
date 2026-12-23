import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { Prisma } from "@prisma/client";
import { moduleLoader } from "../helpers/load-module";
import { createTestDatabaseClient } from "./helpers";

process.env.STRIPE_DEPLOYMENT_ID = "store-test";
process.env.NEXT_PUBLIC_APP_URL = "https://shop.example.com";
process.env.GUEST_ORDER_TOKEN_SECRET = "test-guest-secret-test-guest-secret-0123456789";

const db = createTestDatabaseClient();
const SLUG = "checkout-locks-test";
const EMAIL = "@checkout-locks.example.com";

async function cleanup() {
  const orders = await db.order.findMany({ where: { guestEmail: { endsWith: EMAIL } }, select: { id: true, shippingAddressId: true } });
  await db.orderItem.deleteMany({ where: { orderId: { in: orders.map((order) => order.id) } } });
  await db.order.deleteMany({ where: { id: { in: orders.map((order) => order.id) } } });
  await db.address.deleteMany({ where: { id: { in: orders.flatMap((order) => order.shippingAddressId ?? []) } } });
  await db.product.deleteMany({ where: { slug: { startsWith: SLUG } } });
}

before(cleanup);
after(async () => {
  await cleanup();
  await db.$disconnect();
});

const load = moduleLoader({
  // No retries here: with a common lock order there must be no deadlock at all.
  "@/lib/db": { db, withDbRetry: (operation: () => Promise<unknown>) => operation() },
  "@/lib/auth": { auth: async () => null },
  "@/lib/stripe": { stripe: { checkout: { sessions: { create: async () => ({ id: null, url: "https://checkout.stripe.test/pay", payment_intent: null }) } } } },
  "@/lib/logger": { logger: { info() {}, warn() {}, error() {} } },
  "@/lib/email": { sendOrderPlacedEmails: async () => {}, sendPaidCancelledOrderAlert: async () => {} },
  "@prisma/client": { Prisma },
});

test("simultaneous carts with the same products in opposite order all succeed", async () => {
  const { createOrderCheckout } = load("lib/create-order-checkout.ts");
  const { handleOrderCancellation } = load("lib/order-confirmation.ts");
  const products = await Promise.all([1, 2, 3, 4].map((n) => db.product.create({
    data: { name: `Lock test ${n}`, slug: `${SLUG}-${n}`, description: "Disposable", price: 20, currency: "USD", image: "https://example.com/p.png", images: [], category: "Test", stock: 100 },
  })));
  const order = (cart: typeof products, n: number) => createOrderCheckout(new Request("http://localhost/api/orders", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      total: 80,
      guestEmail: `buyer-${n}${EMAIL}`,
      shippingAddress: { firstName: "A", lastName: "B", email: `buyer-${n}${EMAIL}`, phone: "+49 30 123456", street: "Main street 1", city: "Berlin", state: "", postalCode: "10115", country: "DE" },
      items: cart.map((product) => ({ productId: product.id, quantity: 1, price: 20 })),
    }),
  }));

  const responses: Response[] = await Promise.all(Array.from({ length: 16 }, (_, n) => order(n % 2 ? products : [...products].reverse(), n)));
  assert.deepEqual(responses.map((response) => response.status), Array(16).fill(200));
  const stock = async () => (await db.product.findMany({ where: { slug: { startsWith: SLUG } }, select: { stock: true } })).map((product) => product.stock);
  assert.deepEqual(await stock(), [84, 84, 84, 84]);

  // Half of them are cancelled while new carts arrive.
  const created = await Promise.all(responses.map((response) => response.json() as Promise<{ orderId: string }>));
  const results = await Promise.all([
    ...created.slice(0, 8).map(({ orderId }) => handleOrderCancellation(orderId)),
    ...Array.from({ length: 8 }, (_, n) => order(n % 2 ? products : [...products].reverse(), 100 + n).then((response: Response) => response.status === 200)),
  ]);
  assert.deepEqual(results, Array(16).fill(true));
  assert.deepEqual(await stock(), [84, 84, 84, 84]);
});
