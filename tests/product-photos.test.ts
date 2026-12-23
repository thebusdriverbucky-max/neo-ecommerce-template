import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { moduleLoader } from "./helpers/load-module";

const product = {
  id: "p1", slug: "chair", name: "Chair", description: "Oak chair", category: "Home", stock: 3, price: 10,
  image: "https://res.cloudinary.com/shop/image/upload/chair.jpg", images: [],
};

/** The photo width a browser downloads for a product card, by the rules of srcset and sizes. */
function downloadedWidth(screen: number, pixelRatio: number) {
  const nothing = () => null;
  const { ProductCard } = moduleLoader({
    "./image-hosts.json": createRequire(import.meta.url)("../lib/image-hosts.json"),
    "next/navigation": { useRouter: () => ({}), usePathname: () => "/" },
    "next-cloudinary": { CldImage: nothing },
    "@/lib/cart-store": { useCart: () => ({ addItem() {} }) },
    "@/lib/wishlist-store": { useWishlist: () => ({ items: [], removeItem() {} }), useWishlistStore: () => ({ items: [], removeItem() {} }) },
    "@/components/ui/WishlistButton": { WishlistButton: nothing },
    "@/components/ui/Link": ({ children }: { children: React.ReactNode }) => children,
    "@/components/providers/settings-provider": { useSettings: () => ({ settings: { currency: "USD" }, currency: "USD" }) },
  })("components/shop/product-card.tsx");
  const saved = process.env.NODE_ENV;
  // In development next/image compares the address with next.config.js, which is not loaded here.
  Object.assign(process.env, { NODE_ENV: "production" });
  const html = renderToStaticMarkup(React.createElement(ProductCard, { product }));
  Object.assign(process.env, { NODE_ENV: saved ?? "test" });
  const sizes = /sizes="([^"]*)"/.exec(html)![1];
  const widths = [.../srcSet="([^"]*)"/.exec(html)![1].matchAll(/ (\d+)w/g)].map((match) => Number(match[1]));
  const shown = sizes.split(",").map((rule) => /^(?:\(min-width: (\d+)px\) )?(\d+)vw$/.exec(rule.trim())!)
    .find(([, from]) => !from || screen >= Number(from))![2];
  const needed = (screen * Number(shown) / 100) * pixelRatio;
  return widths.find((width) => width >= needed) ?? widths.at(-1);
}

test("a product card downloads a photo of its own size, not of the whole screen", () => {
  assert.equal(downloadedWidth(1440, 1), 640);
  assert.equal(downloadedWidth(1440, 2), 1080);
  assert.equal(downloadedWidth(800, 1), 640);
  assert.equal(downloadedWidth(390, 3), 1200); // one column on a phone: the card is the screen
});
