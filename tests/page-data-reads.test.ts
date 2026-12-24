import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import * as React from "react";
import { act } from "react";
import { fire } from "./helpers/dom-events";
import { moduleLoader } from "./helpers/load-module";

// Next.js renders pages with a React build that remembers the result of
// `cache` functions until the request ends. In the plain package in node_modules
// `cache` remembers nothing, so this stand-in plays one request.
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
  const load = moduleLoader({ "@/lib/db": { db, default: db } });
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

  const metadata = await page.generateMetadata({ params: Promise.resolve({ slug: "chair" }) });
  await page.default({ params: Promise.resolve({ slug: "chair" }) });

  assert.equal(metadata.title, "Chair");
  assert.equal(reads.product, 1);
});

const SessionProvider = () => null;
const Analytics = () => null;

/** Renders the frame of every page and returns a function that finds a component in it. */
async function frame(session: unknown = null) {
  const { db } = databaseWithReadCounts();
  const nothing = () => null;
  const { default: RootLayout } = moduleLoader({
    react: reactDuringOneRequest(),
    "@/lib/db": { db, default: db },
    "@/lib/auth": { auth: async () => session },
    "next/font/google": { Inter: () => ({ className: "inter" }) },
    "./globals.css": {},
    "next-auth/react": { SessionProvider },
    "@vercel/analytics/react": { Analytics },
    "@/components/layout/navbar": { Navbar: nothing },
    "@/components/layout/footer": { Footer: nothing },
    "@/components/layout/CookieBanner": { CookieBanner: nothing },
    "@/components/providers/settings-provider": { SettingsProvider: nothing },
  })("app/layout.tsx");
  const page = await RootLayout({ children: null });
  const find = (type: unknown, element: any = page): any => element?.type === type
    ? element
    : [element?.props?.children].flat().map((child) => child && find(type, child)).find(Boolean);
  return find;
}

test("every page tells the browser who is signed in, so the browser does not ask", async () => {
  const customer = { user: { id: "u1", name: "Ann", role: "CUSTOMER" }, expires: "2099-01-01T00:00:00.000Z" };
  for (const session of [null, customer]) {
    assert.deepEqual((await frame(session))(SessionProvider).props.session, session);
  }
});

test("the analytics script is asked for on Vercel only: no other host has it", async (t) => {
  const vercel = process.env.VERCEL;
  t.after(() => { if (vercel === undefined) delete process.env.VERCEL; else process.env.VERCEL = vercel; });
  process.env.VERCEL = "1";
  assert.ok((await frame())(Analytics));
  delete process.env.VERCEL;
  assert.equal((await frame())(Analytics), undefined);
});

test("Next.js knows about the smooth scrolling in globals.css, so a new page opens at its top at once", async () => {
  assert.equal((await frame())("html").props["data-scroll-behavior"], "smooth");
});

test("signing in reaches the other open tabs of the store", async () => {
  const { JSDOM } = createRequire(import.meta.url)("jsdom");
  const dom = new JSDOM('<div id="root"></div>', { url: "https://store.example.test/login" });
  const told: string[] = [];
  let answer = "";
  const replaced = {
    window: dom.window, document: dom.window.document, navigator: dom.window.navigator, IS_REACT_ACT_ENVIRONMENT: true,
    BroadcastChannel: class {
      postMessage(message: { event: string }) { told.push(message.event); }
      addEventListener() {}
      removeEventListener() {}
    },
    fetch: async (url: string) => Response.json(
      url.endsWith("/providers") ? { credentials: { id: "credentials", type: "credentials" } }
        : url.endsWith("/csrf") ? { csrfToken: "token" }
        : url.includes("/callback/") ? { url: `https://store.example.test/${answer}` }
        : { user: { id: "u1" } }),
  };
  const saved = Object.keys(replaced).map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)] as const);
  for (const [name, value] of Object.entries(replaced)) Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
  const { createRoot } = await import("react-dom/client");
  const container = dom.window.document.getElementById("root")!;
  const root = createRoot(container);
  try {
    const nothing = () => null;
    const { default: LoginContent } = moduleLoader({
      "next-auth/react": await import("next-auth/react"),
      "next/navigation": { useRouter: () => ({ push() {} }), useSearchParams: () => new URLSearchParams() },
      "@/components/ui/Link": nothing,
      "./social-login": { SocialLogin: nothing },
    })("components/auth/login-content.tsx");
    await act(async () => { root.render(React.createElement(LoginContent)); });
    for (const [name, value] of [["email", "ann@example.test"], ["password", "long-password"]]) {
      const input = container.querySelector(`input[name=${name}]`);
      await act(async () => { fire.change(input, value); });
    }
    const submit = () => act(async () => { fire.submit(container.querySelector("form")); await new Promise((done) => setTimeout(done, 50)); });

    answer = "?error=CredentialsSignin&code=credentials";
    await submit();
    assert.match(container.textContent, /Invalid email or password/);
    assert.deepEqual(told, []);

    answer = "";
    await submit();
    assert.deepEqual(told, ["session"]);
  } finally {
    await act(async () => { root.unmount(); });
    dom.window.close();
    for (const [name, descriptor] of saved) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else Reflect.deleteProperty(globalThis, name);
    }
  }
});
