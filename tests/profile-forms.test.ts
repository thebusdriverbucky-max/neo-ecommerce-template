import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { createRequire } from "node:module";
import React, { act } from "react";
import { redirect, unstable_rethrow } from "next/navigation";
import { moduleLoader } from "./helpers/load-module";

/** What the browser gets when a server action ends with a redirect. */
function redirected(url: string): unknown {
  try {
    return redirect(url);
  } catch (error) {
    return error;
  }
}

async function show(t: TestContext, component: string, name: string, props: object, mocks: Record<string, unknown>) {
  const { JSDOM } = createRequire(import.meta.url)("jsdom");
  const dom = new JSDOM('<div id="root"></div>', { url: "https://store.example.test/profile" });
  const alerts: string[] = [];
  dom.window.confirm = () => true;
  const saved = new Map<string, PropertyDescriptor | undefined>();
  for (const [key, value] of Object.entries({
    window: dom.window, document: dom.window.document, navigator: dom.window.navigator,
    alert: (text: string) => { alerts.push(text); }, IS_REACT_ACT_ENVIRONMENT: true,
  })) {
    saved.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
  }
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
  const load = moduleLoader({
    "next-auth/react": { signOut: () => assert.fail("nobody asked to sign out") },
    "next/navigation": { unstable_rethrow, useRouter: () => ({ refresh() {} }) },
    ...mocks,
  });
  await act(async () => { root.render(React.createElement(load(component)[name], props)); });

  /** Runs a handler of the page and returns the error that leaves it, if any. */
  const run = async (selector: string, handler: "onClick" | "onSubmit") => {
    const element = [...container.querySelectorAll(selector)].at(-1)!;
    const reactProps = (element as any)[Object.keys(element).find((key) => key.startsWith("__reactProps$"))!];
    let leaving: unknown = null;
    await act(async () => { leaving = await reactProps[handler]({ preventDefault() {} }).then(() => null, (error: unknown) => error); });
    return leaving;
  };
  return { container, alerts, run };
}

// Since Next.js 15 a redirect reaches the caller of a server action as an error.
test("a finished account deletion is not reported as a failure", async (t) => {
  const failures = t.mock.method(console, "error", () => {});
  let outcome: unknown = redirected("/");
  const { container, alerts, run } = await show(t, "app/profile/profile-actions", "ProfileActions", {}, {
    "./actions": { deleteAccount: async () => { throw outcome; } },
  });
  assert.equal(await run("button", "onClick"), outcome, "Next.js gets its redirect");
  assert.deepEqual(alerts, []);
  assert.equal(failures.mock.callCount(), 0);

  outcome = new Error("connection lost");
  assert.equal(await run("button", "onClick"), null);
  assert.deepEqual(alerts, ["Failed to delete account"]);
  assert.match(container.textContent!, /Delete Account/, "the customer can try again");
});

const customer = { name: "Ann", email: "ann@example.test", role: "CUSTOMER", createdAt: new Date("2026-01-02T12:00:00Z") };

test("the profile form leaves a redirect to Next.js and explains a lost connection", async (t) => {
  let outcome: unknown = redirected("/login?passwordChanged=1");
  const { container, run } = await show(t, "components/profile/profile-form", "ProfileForm", { user: customer }, {
    "@/app/profile/actions": { updateProfile: async () => { throw outcome; } },
  });
  assert.equal(await run("form", "onSubmit"), outcome);
  assert.doesNotMatch(container.textContent!, /NEXT_REDIRECT/);
  assert.equal(container.querySelector(".text-red-700"), null);

  outcome = new TypeError("Failed to fetch");
  assert.equal(await run("form", "onSubmit"), null);
  assert.match(container.querySelector(".text-red-700")!.textContent!, /Could not save your changes\. Check your connection/);
});

test("the customer reads why a change was refused", async (t) => {
  const { updateProfile } = moduleLoader({
    "@/lib/auth": { auth: async () => ({ user: { id: "u1" } }), signOut: async () => assert.fail("nothing was changed") },
    "@/lib/db": { db: { user: { findUnique: async () => ({ id: "u1", password: "stored-hash" }), update: async () => assert.fail("nothing is written") } } },
    bcryptjs: { compare: async () => false },
    "next/cache": { revalidatePath() {} },
  })("app/profile/actions.ts");
  const { container, run } = await show(t, "components/profile/profile-form", "ProfileForm", { user: customer }, {
    "@/app/profile/actions": {
      // Next.js replaces the message of an error that leaves an action in production.
      updateProfile: async () => updateProfile({ name: "Ann", currentPassword: "mistyped", newPassword: "new-password-1" })
        .catch(() => { throw new Error("An error occurred in the Server Components render."); }),
    },
  });
  assert.equal(await run("form", "onSubmit"), null);
  assert.equal(container.querySelector(".text-red-700")!.textContent, "Invalid current password");
});
