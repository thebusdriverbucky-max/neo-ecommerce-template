import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";
import React, { act } from "react";
import { safeCallbackUrl } from "../lib/safe-callback-url";
import { fire } from "./helpers/dom-events";
import { moduleLoader } from "./helpers/load-module";

const SITE = "https://shop.example.test";

test("after signing in people get to the page they asked for", () => {
  for (const [asked, page] of [
    [null, "/"],
    ["", "/"],
    ["/products?page=2#last", "/products?page=2#last"],
    [`${SITE}/admin/orders?status=PENDING`, "/admin/orders?status=PENDING"], // what next-auth writes
    [SITE, "/"],
  ] as const) {
    assert.equal(safeCallbackUrl(asked, SITE), SITE + page, String(asked));
  }
});

test("a link can lead neither to another site nor to a script", () => {
  for (const value of [
    "https://evil.example", "//evil.example", "/\\evil.example", "/\t/evil.example", "\\\\evil.example",
    `${SITE}.evil.example`, `${SITE}@evil.example`, `${SITE}:444`, "http://shop.example.test/", "https:evil.example",
    "javascript:alert(1)", " JavaScript:alert(1)", "java\nscript:alert(1)", "data:text/html,x", `blob:${SITE}/1`, "http://[",
  ]) {
    assert.equal(new URL(safeCallbackUrl(value, SITE), SITE).origin, SITE, value);
    assert.doesNotMatch(safeCallbackUrl(value, SITE), /script/i, value);
  }
  // Read as a path these are pages of this site, but on their own they name another one.
  for (const value of ["/.//evil.example", "/x/..//evil.example", `${SITE}//evil.example`]) {
    assert.equal(safeCallbackUrl(value, SITE), `${SITE}//evil.example`, value);
  }
});

test("the sign-in page does not follow such a link, neither after the password nor with Google", async () => {
  const { JSDOM } = createRequire(import.meta.url)("jsdom");
  const dom = new JSDOM('<div id="root"></div>', { url: `${SITE}/login` });
  const replaced = { window: dom.window, document: dom.window.document, navigator: dom.window.navigator, IS_REACT_ACT_ENVIRONMENT: true };
  const saved = Object.keys(replaced).map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)] as const);
  for (const [name, value] of Object.entries(replaced)) Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
  const { createRoot } = await import("react-dom/client");
  const container = dom.window.document.getElementById("root")!;
  const root = createRoot(container);
  const went: Record<string, string> = {};
  try {
    const { default: LoginContent } = moduleLoader({
      "next-auth/react": {
        getProviders: async () => ({ google: { id: "google" } }),
        getSession: async () => null,
        signIn: async (provider: string, options: { callbackUrl?: string }) => { if (provider === "google") went.google = options.callbackUrl!; return {}; },
      },
      "next/navigation": {
        useRouter: () => ({ push: (to: string) => { went.password = to; } }),
        useSearchParams: () => new URLSearchParams({ callbackUrl: "javascript:alert(1)" }),
      },
      "@/components/ui/Link": () => null,
    })("components/auth/login-content.tsx");
    await act(async () => { root.render(React.createElement(LoginContent)); });
    for (const [name, value] of [["email", "ann@example.test"], ["password", "long-password"]]) {
      await act(async () => { fire.change(container.querySelector(`input[name=${name}]`), value); });
    }
    await act(async () => { fire.submit(container.querySelector("form")); await new Promise((done) => setTimeout(done, 50)); });
    await act(async () => { fire.click(container.querySelector("button[type=button]")); });
    assert.deepEqual(went, { password: "/", google: "/" });
  } finally {
    await act(async () => { root.unmount(); });
    dom.window.close();
    for (const [name, descriptor] of saved) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else Reflect.deleteProperty(globalThis, name);
    }
  }
});
