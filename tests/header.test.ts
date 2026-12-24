import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test, { type TestContext } from "node:test";
import * as React from "react";
import { act } from "react";
import { fire } from "./helpers/dom-events";
import { moduleLoader } from "./helpers/load-module";

/** Shows a part of the header in a browser that is on the page with this address. */
async function open(t: TestContext, file: string, component: string, address: string) {
  const { JSDOM } = createRequire(import.meta.url)("jsdom");
  const dom = new JSDOM('<div id="root"></div>', { url: "https://store.example.test/" });
  const document = dom.window.document;
  const replaced = { window: dom.window, document, IS_REACT_ACT_ENVIRONMENT: true };
  const saved = Object.keys(replaced).map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)] as const);
  for (const [name, value] of Object.entries(replaced)) Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
  const { createRoot } = await import("react-dom/client");

  let page = new URL(address, dom.window.location.href);
  const asked: string[] = [];
  const router = { push: (url: string) => asked.push(url) };
  const { [component]: Part } = moduleLoader({
    "next/navigation": { useRouter: () => router, useSearchParams: () => page.searchParams, usePathname: () => page.pathname },
  })(file);
  const root = createRoot(document.getElementById("root"));
  const show = () => act(async () => { root.render(React.createElement(Part)); });
  await show();
  t.after(async () => {
    await act(async () => { root.unmount(); });
    dom.window.close();
    for (const [name, descriptor] of saved) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else Reflect.deleteProperty(globalThis, name);
    }
  });

  const field = () => document.querySelector("form input");
  return {
    asked,
    text: () => field().value,
    type: (text: string) => act(async () => { fire.change(field(), text); }),
    submit: () => act(async () => { fire.submit(document.querySelector("form")); }),
    visit: (next: string) => { page = new URL(next, page); return show(); },
  };
}

const SEARCHES = [
  // These tokens open a guest's order and set a new password. They must not end up in the
  // address of the catalogue, which people share.
  ["/orders/7?guest_token=secret", "mug", "/products?search=mug"],
  ["/reset-password?token=secret", " mug ", "/products?search=mug"],
  // The catalogue keeps its filters. The results start on their first page.
  ["/products?category=Lamps&maxPrice=50&page=3", "mug", "/products?category=Lamps&maxPrice=50&search=mug"],
  ["/products?category=Lamps&search=mug&page=2", "", "/products?category=Lamps"],
  ["/products?search=mug", "", "/products"],
];

for (const [address, text, expected] of SEARCHES) {
  test(`searching for "${text}" on ${address} opens ${expected}`, async (t) => {
    const search = await open(t, "components/ui/SearchInput.tsx", "SearchInput", address);
    await search.type(text);
    await search.submit();
    assert.deepEqual(search.asked, [expected]);
  });
}

test("the search field follows the address but never drops what the visitor is typing", async (t) => {
  const search = await open(t, "components/ui/SearchInput.tsx", "SearchInput", "/products?search=lamp");
  assert.equal(search.text(), "lamp");
  await search.visit("/products?search=mug");
  assert.equal(search.text(), "mug");
  await search.visit("/");
  assert.equal(search.text(), "", "the home page shows no old search");

  // Over a slow connection the results arrive while the visitor types on.
  await search.type("wi");
  await search.submit();
  await search.type("wind");
  await search.visit("/products?search=wi");
  assert.equal(search.text(), "wind");
});
