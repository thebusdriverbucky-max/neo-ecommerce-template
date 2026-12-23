// Maintainer/CI integration test. Refuses non-loopback/non-test databases.
import assert from 'node:assert/strict';
import { PrismaClient } from '@prisma/client';
import { bootstrapStore } from '../lib/bootstrap';
import { createManualOrder, expirePendingOrders, transitionManualOrder } from '../lib/manual-order';

const url = new URL(process.env.DATABASE_URL || '');
if (!['127.0.0.1', 'localhost'].includes(url.hostname) || !/^\/lite_(ci|verification)$/.test(url.pathname)) {
  throw new Error('Integration tests require a disposable loopback lite_ci/lite_verification database.');
}
const db = new PrismaClient();
async function main() {
  // Make the disposable verification repeatable without touching non-test rows.
  await db.ownerSetup.deleteMany({ where: { id: 'store-owner' } });
  await db.user.deleteMany({ where: { email: { startsWith: 'owner-', endsWith: '@example.test' } } });
  await bootstrapStore(db);
  const original = await db.contentPage.findUniqueOrThrow({ where: { slug: 'about' } });
  await db.contentPage.update({ where: { id: original.id }, data: { content: 'Integration owner edit', isVisible: false } });
  await bootstrapStore(db); await bootstrapStore(db);
  const preserved = await db.contentPage.findUniqueOrThrow({ where: { id: original.id } });
  assert.equal(preserved.content, 'Integration owner edit'); assert.equal(preserved.isVisible, false);
  await db.contentPage.update({ where: { id: original.id }, data: { content: original.content, isVisible: original.isVisible } });

  const settings = await db.storeSettings.findFirstOrThrow();
  await db.storeSettings.update({ where: { id: settings.id }, data: {
    paymentIban: 'TEST-IBAN', paymentBankName: 'Test Bank', paymentAccountName: 'Test Owner', paymentDetails: 'Use order reference', currency: 'USD', taxRate: 0, shippingCost: 0,
  } });
  const suffix = Date.now().toString();
  const product = await db.product.create({ data: { name: 'Integration product', slug: `integration-${suffix}`, description: 'Disposable', price: 100, image: 'https://example.test/image.png', images: [], category: 'Test', stock: 5 } });
  const input = { actor: { userId: null, guestEmail: 'guest@example.test' }, idempotencyKey: `integration-${suffix}`, items: [{ productId: product.id, quantity: 1 }], shippingAddress: {
    firstName: 'Test', lastName: 'Guest', email: 'guest@example.test', phone: '12345678', street: 'Test street', city: 'Test', state: 'Test', postalCode: '12345', country: 'US',
  } };
  const first = await createManualOrder(db, input);
  const replay = await createManualOrder(db, input);
  assert.equal(first.orderId, replay.orderId); assert.equal(first.total, 100);
  assert.equal((await db.product.findUniqueOrThrow({ where: { id: product.id } })).stock, 4);
  await transitionManualOrder(db, { orderId: first.orderId, nextStatus: 'CANCELLED', adminUserId: 'test-only' });
  assert.equal((await db.product.findUniqueOrThrow({ where: { id: product.id } })).stock, 5);

  // Simultaneous carts with the same products in opposite order must not
  // deadlock, also while other orders are cancelled.
  const shared = await Promise.all([1, 2, 3, 4].map((n) => db.product.create({ data: { name: `Lock test ${n}`, slug: `locks-${suffix}-${n}`, description: 'Disposable', price: 10, image: 'https://example.test/image.png', images: [], category: 'Test', stock: 100 } })));
  const place = (n: number) => createManualOrder(db, { ...input, actor: { userId: null, guestEmail: `locks-${suffix}-${n}@example.test` }, idempotencyKey: `locks-${suffix}-${n}`,
    items: (n % 2 ? shared : [...shared].reverse()).map((item) => ({ productId: item.id, quantity: 1 })) });
  const sharedStock = async () => (await db.product.findMany({ where: { id: { in: shared.map((item) => item.id) } }, select: { stock: true } })).map((item) => item.stock);
  const placed = await Promise.all(Array.from({ length: 16 }, (_, n) => place(n)));
  assert.deepEqual(await sharedStock(), [84, 84, 84, 84]);
  await Promise.all([
    ...placed.slice(0, 8).map((order) => transitionManualOrder(db, { orderId: order.orderId, nextStatus: 'CANCELLED', adminUserId: 'test-only' })),
    ...Array.from({ length: 8 }, (_, n) => place(100 + n)),
  ]);
  assert.deepEqual(await sharedStock(), [84, 84, 84, 84]);

  // Many visitors at once give back the stock of reservations that expired
  // overnight, while others are buying the same products.
  const expiring = await Promise.all(Array.from({ length: 40 }, (_, n) => place(200 + n)));
  await db.order.updateMany({ where: { id: { in: expiring.map((order) => order.orderId) } }, data: { reservationExpiresAt: new Date(Date.now() - 1000) } });
  assert.deepEqual(await sharedStock(), [44, 44, 44, 44]);
  await Promise.all([
    ...Array.from({ length: 10 }, () => expirePendingOrders(db)),
    ...Array.from({ length: 8 }, (_, n) => place(300 + n)),
  ]);
  assert.deepEqual(await sharedStock(), [76, 76, 76, 76]);
  assert.equal(await db.order.count({ where: { id: { in: expiring.map((order) => order.orderId) }, status: 'CANCELLED', stockReleasedAt: { not: null } } }), 40);

  console.log('Real disposable PostgreSQL: bootstrap preservation, IBAN checkout/retry/cancel, simultaneous carts and expired reservations passed.');
}
main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => db.$disconnect());
