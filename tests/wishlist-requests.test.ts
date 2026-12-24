import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import React, { act } from "react";
import { moduleLoader } from "./helpers/load-module";

test("a page with many hearts asks for the wishlist once", async (t) => {
  const { JSDOM } = createRequire(import.meta.url)("jsdom");
  const dom = new JSDOM('<div id="root"></div>', { url: "https://store.example.test/products" });
  const requests: string[] = [];
  const saved = new Map<string, PropertyDescriptor | undefined>();
  for (const [name, value] of Object.entries({
    window: dom.window, document: dom.window.document, navigator: dom.window.navigator, IS_REACT_ACT_ENVIRONMENT: true,
    fetch: async (url: string) => { requests.push(url); return Response.json([{ productId: "p3" }]); },
  })) {
    saved.set(name, Object.getOwnPropertyDescriptor(globalThis, name));
    Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
  }
  const { createRoot } = await import("react-dom/client");
  const container = dom.window.document.getElementById("root")!;
  const root = createRoot(container);
  t.after(async () => {
    await act(async () => { root.unmount(); });
    dom.window.close();
    for (const [name, descriptor] of saved) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else Reflect.deleteProperty(globalThis, name);
    }
  });
  const session = { data: { user: { id: "u1" } } };
  const { WishlistButton } = moduleLoader({
    "next-auth/react": { useSession: () => session },
    "next/navigation": { useRouter: () => ({ push() {}, refresh() {} }) },
  })("components/ui/WishlistButton.tsx");

  await act(async () => {
    root.render(Array.from({ length: 12 }, (_, i) => React.createElement(WishlistButton, { key: i, productId: `p${i}` })));
  });

  assert.deepEqual(requests, ["/api/wishlist"]);
  assert.equal(container.querySelectorAll('[aria-label="Remove from wishlist"]').length, 1);
});
