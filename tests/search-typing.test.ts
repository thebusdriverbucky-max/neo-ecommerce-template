import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test, { type TestContext } from "node:test";
import * as React from "react";
import { act } from "react";
import { fire } from "./helpers/dom-events";
import { moduleLoader } from "./helpers/load-module";

/** Shows a page with a search field. Its address changes only when the test says so, as over a slow connection. */
async function open(t: TestContext, file: string, component: string) {
  const { JSDOM } = createRequire(import.meta.url)("jsdom");
  const dom = new JSDOM('<div id="root"></div>', { url: "https://store.example.test/" });
  const replaced = {
    window: dom.window, document: dom.window.document, IS_REACT_ACT_ENVIRONMENT: true,
    fetch: async () => Response.json({ products: [], total: 0 }),
  };
  const saved = Object.keys(replaced).map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)] as const);
  for (const [name, value] of Object.entries(replaced)) Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
  const { createRoot } = await import("react-dom/client");
  t.mock.timers.enable({ apis: ["setTimeout"] });

  let address = new URLSearchParams();
  const asked: string[] = [];
  const router = { push: (url: string) => asked.push(`new step: ${url}`), replace: (url: string) => asked.push(url) };
  const { [component]: Page } = moduleLoader({
    "next/navigation": { useRouter: () => router, useSearchParams: () => address, usePathname: () => "/products" },
    "@/components/providers/settings-provider": { useSettings: () => ({ settings: null }) },
    "@/components/shop/product-grid": { ProductGrid: () => null },
  })(file);
  const root = createRoot(dom.window.document.getElementById("root"));
  const show = () => act(async () => { root.render(React.createElement(Page)); });
  await show();
  t.after(async () => {
    await act(async () => { root.unmount(); });
    dom.window.close();
    for (const [name, descriptor] of saved) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else Reflect.deleteProperty(globalThis, name);
    }
  });

  const field = () => dom.window.document.querySelector('input[type="text"]');
  return {
    asked,
    text: () => field().value,
    type: (text: string) => act(async () => { fire.change(field(), text); }),
    wait: () => act(async () => { t.mock.timers.tick(400); }),
    arrive: (query: string) => { address = new URLSearchParams(query); return show(); },
  };
}

test("letters typed while the catalogue is searching stay in the field", async (t) => {
  const page = await open(t, "app/(shop)/products/page.tsx", "default");
  await page.type("w");
  await page.wait();
  await page.type("wi");
  await page.arrive("search=w");
  assert.equal(page.text(), "wi");

  await page.wait();
  await page.arrive("search=wi");
  await page.type("wi ");
  await page.wait();
  assert.equal(page.text(), "wi ", "the visitor may go on with the next word");
  assert.deepEqual(page.asked, ["/products?search=w", "/products?search=wi"]);

  // The browser's Back button or a search in the header.
  await page.arrive("search=lamp");
  assert.equal(page.text(), "lamp");
  await page.wait();
  assert.equal(page.asked.length, 2);
});

test("the wishlist is loaded once when it opens and stays one step in the browser's history", async (t) => {
  const page = await open(t, "components/shop/wishlist-filters.tsx", "WishlistFilters");
  await page.wait();
  assert.deepEqual(page.asked, []);

  await page.type("l");
  await page.type("lamp ");
  await page.wait();
  assert.deepEqual(page.asked, ["/wishlist?q=lamp&sort=desc"]);
  await page.arrive("q=lamp&sort=desc");
  await page.wait();
  assert.equal(page.text(), "lamp ");
  assert.equal(page.asked.length, 1);
});
