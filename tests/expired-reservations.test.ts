import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { expirePendingOrders } from "../lib/manual-order";

const NOW = new Date("2030-01-08T12:00:00Z");
const YESTERDAY = "2030-01-07T12:00:00Z";
const TOMORROW = "2030-01-09T12:00:00Z";

/** A fresh in-memory store with three products and one discount code. */
async function createStore() {
  const database = new PGlite();
  const migrations = path.resolve("prisma/migrations");
  const names = readdirSync(migrations, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort();
  for (const name of names) await database.exec(readFileSync(path.join(migrations, name, "migration.sql"), "utf8"));
  await database.exec(`
    INSERT INTO "Product" (id, name, slug, description, price, image, images, category, stock, "updatedAt")
      SELECT id, id, id, 'Test', 10, 'https://img.test/a.jpg', '{}', 'Test', 10, now() FROM unnest(ARRAY['lamp', 'chair', 'table']) id;
    INSERT INTO "DiscountCode" (id, code, type, value, used, "updatedAt") VALUES ('d', 'SAVE', 'FIXED', 1, 5, now());`);

  const rows = async (text: string, values: unknown[] = []) => (await database.query<any>(text, values)).rows;

  // The part of Prisma Client that the cleanup uses.
  const statements: string[] = [];
  const run = (text: string, values: unknown[]) => { statements.push(text); return rows(text, values); };
  const raw = (parts: TemplateStringsArray, ...values: unknown[]) =>
    run(parts.reduce((text, part, index) => `${text}$${index}${part}`), values);
  const db = {
    $queryRaw: raw,
    $executeRaw: raw,
    $transaction: (body: (tx: unknown) => Promise<unknown>) => body(db),
    order: {
      findMany: ({ where, take }: any) => run(
        `SELECT id FROM "Order" WHERE status = 'PENDING' AND "stockReleasedAt" IS NULL AND "reservationExpiresAt" <= $1
         ORDER BY "reservationExpiresAt" LIMIT $2`, [where.reservationExpiresAt.lte, take]),
      updateMany: ({ where, data }: any) => {
        const columns = Object.keys(data);
        const changes = columns.map((column, index) => `"${column}" = $${index + 1}`).join(", ");
        return run(`UPDATE "Order" SET ${changes} WHERE id = ANY($${columns.length + 1})`, [...Object.values(data), where.id.in]);
      },
    },
  };

  return {
    db,
    statements,
    close: () => database.close(),
    order: async (id: string) => (await rows(`SELECT * FROM "Order" WHERE id = $1`, [id]))[0],
    stock: async () => Object.fromEntries((await rows(`SELECT id, stock FROM "Product"`)).map((row) => [row.id, row.stock])),
    discountUses: async () => (await rows(`SELECT used FROM "DiscountCode"`))[0].used,
    addOrder: async (id: string, items: Record<string, number>, order: { expires?: string; status?: string; discountCode?: string } = {}) => {
      await rows(`INSERT INTO "Order" (id, status, subtotal, tax, total, "shippingCost", "discountCode", "checkoutIpHash", "reservationExpiresAt", "updatedAt")
        VALUES ($1, $2, 10, 0, 10, 0, $3, 'hash', $4, now())`, [id, order.status ?? "PENDING", order.discountCode ?? null, order.expires ?? YESTERDAY]);
      for (const [productId, quantity] of Object.entries(items)) {
        await rows(`INSERT INTO "OrderItem" (id, "orderId", "productId", quantity, price) VALUES ($1, $2, $3, $4, 10)`, [`${id}-${productId}`, id, productId, quantity]);
      }
    },
  };
}

test("expired orders give back stock and discount uses together; other orders keep theirs", async () => {
  const store = await createStore();
  try {
    await store.addOrder("first", { lamp: 2, chair: 1 }, { discountCode: "SAVE" });
    await store.addOrder("second", { lamp: 3 }, { discountCode: "SAVE" });
    await store.addOrder("open", { lamp: 1 }, { expires: TOMORROW, discountCode: "SAVE" });
    await store.addOrder("paid", { table: 4 }, { status: "CONFIRMED" });
    const returned: string[][] = [];

    const count = await expirePendingOrders(store.db, NOW, 100, { onStockReleased: async (ids) => { returned.push([...ids].sort()); } });

    assert.equal(count, 2);
    assert.deepEqual(await store.stock(), { lamp: 15, chair: 11, table: 10 });
    assert.equal(await store.discountUses(), 3);
    assert.deepEqual(returned, [["chair", "lamp"]]);
    const first = await store.order("first");
    assert.equal(first.status, "CANCELLED");
    assert.ok(first.stockReleasedAt && first.reservationExpiredAt && first.discountReleasedAt);
    assert.equal(first.checkoutIpHash, null);
    assert.equal((await store.order("open")).status, "PENDING");
    assert.equal((await store.order("paid")).status, "CONFIRMED");

    // Nothing is given back twice.
    assert.equal(await expirePendingOrders(store.db, NOW), 0);
    assert.deepEqual(await store.stock(), { lamp: 15, chair: 11, table: 10 });
  } finally {
    await store.close();
  }
});

test("a visitor waits for the same few queries whether 2 or 100 orders expired", async () => {
  const store = await createStore();
  try {
    const release = async (orders: number) => {
      for (let index = 0; index < orders; index++) await store.addOrder(`order-${orders}-${index}`, { lamp: 1, chair: 1 });
      store.statements.length = 0;
      assert.equal(await expirePendingOrders(store.db, NOW), orders);
      return store.statements.length;
    };
    const few = await release(2);
    assert.ok(few <= 6, `${few} queries`);
    assert.equal(await release(100), few);
    assert.deepEqual(await store.stock(), { lamp: 112, chair: 112, table: 10 });
  } finally {
    await store.close();
  }
});
