import assert from "node:assert/strict";
import test from "node:test";
import { Prisma } from "@prisma/client";
import { moduleLoader } from "./helpers/load-module";

const chair = {
  id: "p1", slug: "chair", name: "Chair", description: "Oak chair", category: "Home",
  image: "https://img.test/chair.jpg", images: [], stock: 3, reviewCount: 2, isArchived: false,
  price: new Prisma.Decimal("19.90"), rating: new Prisma.Decimal("4.5"), createdAt: new Date("2026-01-02"),
};
const db = {
  storeSettings: { findFirst: async () => ({ storeName: "Shop", currency: "USD" }) },
  product: { findMany: async () => [chair], findUnique: async () => chair },
  wishlist: { findMany: async () => [{ id: "w1", product: chair }] },
};

/** Everything a page gives to its components: the props, all the way down. */
function contents(value: unknown): any[] {
  return value && typeof value === "object" ? [value, ...Object.values(value).flatMap(contents)] : [];
}

// React sends the browser plain values only and complains about every Decimal object.
for (const [name, file, props] of [
  ["home page", "app/page.tsx", {}],
  ["product page", "app/(shop)/products/[slug]/page.tsx", { params: Promise.resolve({ slug: "chair" }) }],
  ["wishlist", "app/(shop)/wishlist/page.tsx", { searchParams: Promise.resolve({}) }],
] as const) {
  test(`the ${name} gives the browser plain prices`, async () => {
    const { default: Page } = moduleLoader({
      "@/lib/db": { db, default: db },
      "@/lib/auth": { auth: async () => ({ user: { id: "u1" } }) },
      "@/components/ui/StoreImage": {},
      "next-auth/react": {},
      "next-cloudinary": {},
      "@/lib/reservation-cleanup": { releaseExpiredReservationsForStorefront: async () => {} },
    })(file);
    const given = contents(await Page(props));

    assert.ok(given.some(({ id, price, rating }) => id === "p1" && price === 19.9 && rating === 4.5));
    assert.deepEqual(given.filter((value) => Prisma.Decimal.isDecimal(value)), []);
  });
}
