import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test, { type TestContext } from "node:test";
import * as React from "react";
import { act } from "react";
import { fire } from "./helpers/dom-events";
import { moduleLoader } from "./helpers/load-module";

/**
 * Shows a part of the header in a browser that is on the page with this address.
 * Never give an element to `assert`: a failed check would print the whole page and
 * need gigabytes of memory for it. Compare texts or true and false.
 */
async function open(t: TestContext, file: string, component: string, address: string, role?: "USER" | "ADMIN") {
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
  const link = ({ onClick, prefetch, ...rest }: any) =>
    React.createElement("a", { ...rest, onClick: (event: Event) => { event.preventDefault(); onClick?.(event); } });
  const { [component]: Part } = moduleLoader({
    "next/navigation": { useRouter: () => router, useSearchParams: () => page.searchParams, usePathname: () => page.pathname },
    "next/link": { __esModule: true, default: link },
    "next-auth/react": { useSession: () => ({ data: role ? { user: { role } } : null }), signOut: () => asked.push("sign out") },
    "@/components/providers/settings-provider": { useSettings: () => ({ settings: { storeName: "Tested Store" } }) },
    "@/lib/cart-store": { useCart: () => ({ getTotalItems: () => 2 }) },
    "@/lib/wishlist-store": { useWishlist: () => ({ items: ["a", "b", "c"] }) },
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

  // The menu comes after the bar: while it is open, its search field is the last one.
  const form = () => [...document.querySelectorAll("form")].at(-1);
  const field = () => form().querySelector("input");
  return {
    asked, document,
    click: (target: Element | null) => act(async () => { fire.click(target!); }),
    text: () => field().value,
    type: (text: string) => act(async () => { fire.change(field(), text); }),
    submit: () => act(async () => { fire.submit(form()); }),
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

/** The header on a phone: the button of the menu, and the menu while it is open. */
async function phone(t: TestContext, role?: "USER" | "ADMIN") {
  const header = await open(t, "components/layout/navbar.tsx", "Navbar", "/", role);
  const button: HTMLButtonElement = header.document.querySelector('button[aria-label="Menu and search"]');
  const menu = (): HTMLElement => header.document.getElementById("mobile-menu");
  return { ...header, button, menu, isOpen: () => menu() !== null };
}

const ROWS = [
  ["a guest", undefined, ["Home", "All Products", "Sign In"]],
  ["a customer", "USER", ["Home", "All Products", "My Wishlist3", "My Profile", "Sign Out"]],
  ["an admin", "ADMIN", ["Home", "All Products", "Admin", "My Wishlist3", "My Profile", "Sign Out"]],
] as const;

for (const [who, role, rows] of ROWS) {
  test(`the phone menu has the search field and everything ${who} needs`, async (t) => {
    const header = await phone(t, role);
    assert.equal(header.isOpen(), false);
    assert.equal(header.button.getAttribute("aria-expanded"), "false");

    await header.click(header.button);
    assert.equal(header.button.getAttribute("aria-expanded"), "true");
    const [first, ...others] = header.menu().querySelectorAll("input, a, button");
    assert.equal(first.getAttribute("aria-label"), "Search products");
    assert.deepEqual(others.map((row) => row.textContent), rows);
  });
}

test("the cart is one tap away and says what is in it", async (t) => {
  const { document } = await phone(t);
  const cart = document.querySelector('a[href="/cart"]');
  assert.equal(cart.textContent, "2");
  assert.equal(cart.getAttribute("aria-label"), "Cart, items: 2");
});

test("the phone menu closes when it has done its work", async (t) => {
  const header = await phone(t, "USER");
  const { button, menu, isOpen, document } = header;
  const closes = async (how: string, action: () => unknown) => {
    await header.click(button);
    assert.equal(isOpen(), true, `opens before: ${how}`);
    await action();
    assert.equal(isOpen(), false, `closes after: ${how}`);
  };
  await closes("second tap on the button", () => header.click(button));
  await closes("tap beside the menu", () => header.click(menu().previousElementSibling));
  await closes("link to the page that is already open", () => header.click(menu().querySelector('a[href="/"]')));
  await closes("name of the store, on the home page", () => header.click(document.querySelector('nav > :first-child > :nth-child(2) a')));
  await closes("cart", () => header.click(document.querySelector('a[href="/cart"]')));
  await closes("search", async () => { await header.type("mug"); await header.submit(); });
  await closes("another page and back", async () => { await header.visit("/products"); await header.visit("/"); });
  await closes("Escape", () => act(async () => {
    document.dispatchEvent(new document.defaultView.KeyboardEvent("keydown", { key: "Escape" }));
  }));
  assert.equal(document.activeElement === button, true, "after Escape the keyboard is back on the button");
  assert.deepEqual(header.asked, ["/products?search=mug"]);
});

test("a long store name fits its place in the header and stays readable", () => {
  const { storeNameFontSize } = moduleLoader({})("lib/store-name.ts");
  // Works out the CSS for a place of this many pixels, on a phone.
  const size = (name: string, place: number): number => {
    const formula = storeNameFontSize(name).replaceAll("var(--max-size)", "26").replaceAll("px", "")
      .replace(/([\d.]+)cqw/g, (_: string, part: string) => String((Number(part) * place) / 100));
    const clamp = (low: number, value: number, high: number) => Math.max(low, Math.min(value, high));
    return new Function("max", "min", "clamp", `return ${formula}`)(Math.max, Math.min, clamp);
  };
  // The place on a screen of 320 or 375 pixels, and the real width of the longest line in bold Inter, in em.
  const names: Array<[string, number, number]> = [
    ["Tested Store", 204, 6.17],
    ["Limassol Fishing Supplies", 259, 12.61], // one line
    ["Grandma's Handmade Ceramics & Gifts", 259, 10.88], // two lines
    ["International Refrigeration Supplies", 259, 10.87], // two lines of different length
  ];
  for (const [name, place, line] of names) {
    assert.ok(size(name, place) >= 18, `${name}: ${size(name, place)} px`);
    assert.ok(size(name, place) * line <= place, `${name} is wider than its place`);
  }
  assert.equal(size("Tested Store", 204), 26);
  assert.equal(size("Any name ".repeat(11), 204), 15);
});
