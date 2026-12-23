import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import React from "react";
import { act, Simulate } from "react-dom/test-utils";
import { moduleLoader } from "./helpers/load-module";

/** Shows an error page after a failed server render and presses its button. */
async function showAndTryAgain(file: string) {
  const { JSDOM, VirtualConsole } = createRequire(import.meta.url)("jsdom");
  const virtualConsole = new VirtualConsole();
  let reloads = 0;
  // jsdom cannot reload a page. It reports the attempt instead.
  virtualConsole.on("jsdomError", (error: Error) => { if (error.message.includes("navigation")) reloads += 1; });
  const dom = new JSDOM('<div id="root"></div>', { url: "https://store.example.test", virtualConsole });
  const saved = new Map<string, PropertyDescriptor | undefined>();
  for (const [name, value] of Object.entries({ window: dom.window, document: dom.window.document, navigator: dom.window.navigator, IS_REACT_ACT_ENVIRONMENT: true })) {
    saved.set(name, Object.getOwnPropertyDescriptor(globalThis, name));
    Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
  }
  const { createRoot } = await import("react-dom/client");
  const container = dom.window.document.getElementById("root")!;
  const root = createRoot(container);
  const logged = console.error;
  console.error = () => {};
  try {
    const page = moduleLoader({ "./globals.css": {} })(file).default;
    // The message Next.js gives every server error in production.
    const error = new Error("An error occurred in the Server Components render. The specific message is omitted in production builds.");
    await act(async () => { root.render(React.createElement(page, { error, reset() {} })); });
    const text = container.textContent;
    const button = container.querySelector("button");
    const needsStylesheet = container.querySelector("[class]") !== null || !button.style.background;
    await act(async () => { Simulate.click(button); });
    return { text, reloads, needsStylesheet };
  } finally {
    await act(async () => { root.unmount(); });
    console.error = logged;
    dom.window.close();
    for (const [name, descriptor] of saved) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else Reflect.deleteProperty(globalThis, name);
    }
  }
}

for (const file of ["app/error.tsx", "app/global-error.tsx"]) {
  test(`${file}: readable for a customer, and "Try again" loads the page again`, async () => {
    const { text, reloads } = await showAndTryAgain(file);
    assert.doesNotMatch(text, /Server Components|production builds/);
    assert.match(text, /Please try again in a minute/);
    assert.equal(reloads, 1);
  });
}

// Next.js gives this page no stylesheet, not even one it imports.
test("the page that replaces the whole layout is styled without a stylesheet", async () => {
  assert.equal((await showAndTryAgain("app/global-error.tsx")).needsStylesheet, false);
});
