import assert from "node:assert/strict";
import test, { mock } from "node:test";
import { NextRequest } from "next/server";
import { authConfig } from "../lib/auth.config";

// Before 5.0.0-beta.32 next-auth put the error itself into `auth`, so a check
// like `if (session)` passed for every visitor (GHSA-8fpg-xm3f-6cx3).
test("a deployment without its sign-in secret treats every visitor as signed out", async () => {
  const saved = { AUTH_SECRET: process.env.AUTH_SECRET, NEXTAUTH_SECRET: process.env.NEXTAUTH_SECRET };
  for (const name of Object.keys(saved)) delete process.env[name];
  const quiet = mock.method(console, "error", () => {});
  try {
    // next-auth ships ES modules only, so it has to be loaded with import().
    const { default: NextAuth } = await import("next-auth");
    const { auth } = NextAuth({ ...authConfig, providers: [] });
    let seen: unknown = "not called";
    await auth((request) => { seen = request.auth; })(new NextRequest("https://shop.example.com/"), { params: Promise.resolve({}) });
    assert.equal(seen, null);
  } finally {
    quiet.mock.restore();
    for (const [name, value] of Object.entries(saved)) if (value !== undefined) process.env[name] = value;
  }
});
