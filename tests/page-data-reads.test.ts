import assert from "node:assert/strict";
import test from "node:test";
import * as React from "react";
import { moduleLoader } from "./helpers/load-module";

// Next.js renders pages with a React build that remembers the result of
// `cache` functions until the request ends. The plain package in node_modules
// has no `cache`, so this stand-in plays one request.
function reactDuringOneRequest() {
  return {
    ...React,
    cache: (read: (...args: unknown[]) => unknown) => {
      const seen = new Map<unknown, unknown>();
      return (key: unknown) => {
        if (!seen.has(key)) seen.set(key, read(key));
        return seen.get(key);
      };
    },
  };
}

const product = {
  id: "p1", slug: "chair", name: "Chair", description: "Oak chair", category: "Home",
  image: "https://img.test/chair.jpg", images: [], price: 10, comparePrice: null, stock: 3,
  isArchived: false, averageRating: 0, reviewCount: 0,
};

function databaseWithReadCounts() {
  const reads = { settings: 0, product: 0 };
  return {
    reads,
    db: {
      storeSettings: { findFirst: async () => { reads.settings += 1; return { storeName: "Shop" }; } },
      product: {
        findUnique: async () => { reads.product += 1; return product; },
        findMany: async () => [],
      },
    },
  };
}

test("layout, metadata and page share one read of the store settings", async () => {
  const { db, reads } = databaseWithReadCounts();
  const load = moduleLoader({ react: reactDuringOneRequest(), "@/lib/db": { db, default: db } });
  const { getStoreSettings } = load("lib/store-settings.ts");

  const [first, second, third] = await Promise.all([getStoreSettings(db), getStoreSettings(), getStoreSettings(db)]);

  assert.equal(first.storeName, "Shop");
  assert.deepEqual([second, third], [first, first]);
  assert.equal(reads.settings, 1);
});

test("settings are read again on every call outside a page render", async () => {
  const { db, reads } = databaseWithReadCounts();
  // Plain React, as in API routes, cron jobs and scripts.
  const load = moduleLoader({ react: { ...React, cache: undefined }, "@/lib/db": { db, default: db } });
  const { getStoreSettings } = load("lib/store-settings.ts");

  await getStoreSettings();
  await getStoreSettings();

  assert.equal(reads.settings, 2);
});

test("a product page reads its product once for the page and its metadata", async () => {
  const { db, reads } = databaseWithReadCounts();
  const nothing = () => null;
  const load = moduleLoader({
    react: reactDuringOneRequest(),
    "@/lib/db": { db, default: db },
    "@/components/shop/product-card": { ProductCard: nothing },
    "@/components/shop/add-to-cart-button": { AddToCartButton: nothing },
    "@/components/shop/product-reviews": { ProductReviews: nothing },
    "@/components/shop/ProductDescription": { ProductDescription: nothing },
    "@/components/shop/ProductGallery": { ProductGallery: nothing },
    "@/components/ui/WishlistButton": { WishlistButton: nothing },
    "@/lib/reservation-cleanup": { releaseExpiredReservationsForStorefront: async () => {} },
  });
  const page = load("app/(shop)/products/[slug]/page.tsx");

  const metadata = await page.generateMetadata({ params: { slug: "chair" } });
  await page.default({ params: { slug: "chair" } });

  assert.equal(metadata.title, "Chair");
  assert.equal(reads.product, 1);
});
