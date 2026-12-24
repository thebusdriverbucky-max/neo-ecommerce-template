import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import React, { act } from "react";
import { fire } from "./helpers/dom-events";
import { moduleLoader } from "./helpers/load-module";

test("branding can be edited in a store without Cloudinary", async (t) => {
  const { JSDOM } = createRequire(import.meta.url)("jsdom");
  const dom = new JSDOM('<div id="root"></div>', { url: "https://store.example.test/admin/settings" });
  const saved = new Map<string, PropertyDescriptor | undefined>();
  for (const [key, value] of Object.entries({
    window: dom.window, document: dom.window.document, navigator: dom.window.navigator, IS_REACT_ACT_ENVIRONMENT: true,
  })) {
    saved.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
  }
  for (const name of ["NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME", "NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET"]) delete process.env[name];
  const settings = { storeName: "Store", currency: "USD", taxRate: 0, shippingCost: 0, freeShippingThreshold: null, heroTitle: "Winter sale" };
  const { default: SettingsPage } = moduleLoader({
    "@/app/actions/settings": { getSettings: async () => ({ success: true, data: settings }), updateSettings: async () => ({ success: true }) },
    "@/app/actions/cms": { getPages: async () => ({ success: true, data: [] }) },
    // The real widget does the same when no cloud name is configured.
    "next-cloudinary": { CldUploadWidget: () => { throw new Error("A Cloudinary Cloud name is required"); } },
  })("app/(dashboard)/admin/settings/page.tsx");

  const { createRoot } = await import("react-dom/client");
  const container = dom.window.document.getElementById("root")!;
  const root = createRoot(container);
  t.after(async () => {
    await act(async () => { root.unmount(); });
    dom.window.close();
    for (const [key, descriptor] of saved) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    }
  });
  await act(async () => { root.render(React.createElement(SettingsPage)); });
  const branding = [...container.querySelectorAll("button")].find((button) => /Branding/.test(button.textContent!))!;
  await act(async () => { fire.click(branding); });

  assert.equal(container.querySelector('[name="heroTitle"]')!.value, "Winter sale");
  assert.ok(container.querySelector('[name="faviconUrl"]'), "an image address can still be pasted");
  assert.match(container.textContent!, /Upload is not configured/);
});
