import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import React from "react";
import { act, Simulate } from "react-dom/test-utils";
import { moduleLoader } from "./helpers/load-module";

const PAGES = {
  "sign-in page": "components/auth/login-content.tsx",
  "registration page": "app/(auth)/register/page.tsx",
};

/** Clicks every button except the form's own and reports what each one started. */
async function clickProviderButtons(file: string, providers: Record<string, unknown>) {
  const { JSDOM } = createRequire(import.meta.url)("jsdom");
  const dom = new JSDOM('<div id="root"></div>', { url: "https://store.example.test" });
  const saved = new Map<string, PropertyDescriptor | undefined>();
  for (const [name, value] of Object.entries({ window: dom.window, document: dom.window.document, navigator: dom.window.navigator, IS_REACT_ACT_ENVIRONMENT: true })) {
    saved.set(name, Object.getOwnPropertyDescriptor(globalThis, name));
    Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
  }
  const { createRoot } = await import("react-dom/client");
  const container = dom.window.document.getElementById("root")!;
  const root = createRoot(container);
  const started: string[] = [];
  const results: string[] = [];
  try {
    const page = moduleLoader({
      "next-auth/react": { getProviders: async () => providers, signIn: (provider: string) => { started.push(provider); } },
      "next/navigation": { useRouter: () => ({ push() {} }), useSearchParams: () => new URLSearchParams() },
      "@/components/ui/Link": ({ href, children }: { href: string; children: React.ReactNode }) => React.createElement("a", { href }, children),
    })(file).default;
    await act(async () => { root.render(React.createElement(page)); });
    for (const button of container.querySelectorAll("button")) {
      if (button.closest("form")) continue;
      started.length = 0;
      await act(async () => { Simulate.click(button); });
      results.push(started[0] ?? `"${button.textContent}" does nothing`);
    }
    return results;
  } finally {
    await act(async () => { root.unmount(); });
    dom.window.close();
    for (const [name, descriptor] of saved) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else Reflect.deleteProperty(globalThis, name);
    }
  }
}

for (const [name, file] of Object.entries(PAGES)) {
  test(`${name}: only providers that are configured have a button, and it works`, async () => {
    assert.deepEqual(await clickProviderButtons(file, {}), []);
    assert.deepEqual(await clickProviderButtons(file, { google: { id: "google" } }), ["google"]);
  });
}

test("Google is offered only when both of its keys are set", () => {
  const registered = (GOOGLE_ID: string, GOOGLE_SECRET: string) => {
    const saved = { ...process.env };
    Object.assign(process.env, { GOOGLE_ID, GOOGLE_SECRET });
    let providers: Array<{ id: string }> = [];
    try {
      moduleLoader({
        "next-auth": { __esModule: true, CredentialsSignin: Error, default: (config: { providers: Array<{ id: string }> }) => { providers = config.providers; return {}; } },
        "next-auth/providers/credentials": () => ({ id: "credentials" }),
        "next-auth/providers/google": () => ({ id: "google" }),
        "@auth/prisma-adapter": { PrismaAdapter: () => ({}) },
        "@/lib/db": { db: {} },
      })("lib/auth.ts");
    } finally {
      for (const name of ["GOOGLE_ID", "GOOGLE_SECRET"]) {
        if (saved[name] === undefined) delete process.env[name];
        else process.env[name] = saved[name];
      }
    }
    return providers.map((provider) => provider.id);
  };

  assert.deepEqual(registered("", ""), ["credentials"]);
  assert.deepEqual(registered("client-id", " "), ["credentials"]);
  assert.deepEqual(registered("client-id", "secret"), ["google", "credentials"]);
});
