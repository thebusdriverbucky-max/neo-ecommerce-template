import assert from "node:assert/strict";
import test from "node:test";
import { NextRequest } from "next/server";
import { authConfig } from "../lib/auth.config";
import { moduleLoader } from "./helpers/load-module";

const ORIGIN = "https://shop.example.com";

// A production deployment outside Vercel: no AUTH_TRUST_HOST. NEXTAUTH_URL is
// what lib/auth.config.ts makes of NEXT_PUBLIC_APP_URL, see the last test.
async function onOtherHost<T>(run: () => Promise<T>): Promise<T> {
  const saved = { ...process.env };
  for (const name of ["VERCEL", "CF_PAGES", "AUTH_URL", "AUTH_TRUST_HOST", "AUTH_SECRET"]) delete process.env[name];
  Object.assign(process.env, {
    NODE_ENV: "production",
    NEXTAUTH_URL: ORIGIN,
    NEXTAUTH_SECRET: "test-secret-at-least-32-characters-long",
  });
  try {
    return await run();
  } finally {
    for (const name of Object.keys(process.env)) if (!(name in saved)) delete process.env[name];
    Object.assign(process.env, saved);
  }
}

// next-auth ships ES modules only, so it has to be loaded with import().
async function createHandlers() {
  const { default: NextAuth } = await import("next-auth");
  const { default: Credentials } = await import("next-auth/providers/credentials");
  return NextAuth({ ...authConfig, providers: [Credentials({ credentials: {}, authorize: async () => null })] }).handlers;
}

test("auth endpoints answer on hosts other than Vercel without AUTH_TRUST_HOST", async () => {
  await onOtherHost(async () => {
    const { GET } = await createHandlers();
    for (const action of ["session", "csrf", "providers"]) {
      const response = await GET(new NextRequest(`${ORIGIN}/api/auth/${action}`));
      assert.equal(response.status, 200, `/api/auth/${action}`);
    }
  });
});

test("auth URLs come from NEXTAUTH_URL even when the Host header is spoofed", async () => {
  await onOtherHost(async () => {
    const { GET } = await createHandlers();
    const response = await GET(new NextRequest("https://evil.example/api/auth/providers", {
      headers: { host: "evil.example", "x-forwarded-host": "evil.example" },
    }));
    const body = await response.text();
    assert.equal(response.status, 200);
    assert.ok(body.includes(`${ORIGIN}/api/auth/callback/credentials`), body);
    assert.ok(!body.includes("evil.example"), body);
  });
});

test("next-auth gets the address from NEXT_PUBLIC_APP_URL, and an address of its own stays", async () => {
  await onOtherHost(async () => {
    const nextAuthUrl = (appUrl: string, own?: string) => {
      process.env.NEXT_PUBLIC_APP_URL = appUrl;
      if (own === undefined) delete process.env.NEXTAUTH_URL; else process.env.NEXTAUTH_URL = own;
      moduleLoader({})("lib/auth.config.ts");
      return process.env.NEXTAUTH_URL;
    };
    assert.equal(nextAuthUrl(`${ORIGIN}/`), ORIGIN);
    assert.equal(nextAuthUrl(ORIGIN, ""), ORIGIN);
    assert.equal(nextAuthUrl(ORIGIN, "https://auth.example.com"), "https://auth.example.com");
    assert.equal(nextAuthUrl("yourdomain"), undefined);
  });
});
