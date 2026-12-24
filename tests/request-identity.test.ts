import assert from "node:assert/strict";
import { createRequire } from "node:module";
import path from "node:path";
import test, { beforeEach } from "node:test";
import { PHASE_PRODUCTION_BUILD } from "next/constants";
import { moduleLoader } from "./helpers/load-module";

const PLATFORM_VARIABLES = ["VERCEL", "BUILD_PLATFORM", "COOLIFY_RESOURCE_UUID", "CLIENT_IP_HEADER", "NETLIFY"];
beforeEach(() => { for (const name of PLATFORM_VARIABLES) delete process.env[name]; });

const { getTrustedClientIdentifier } = moduleLoader({})("lib/request-identity.ts");
const identify = (headers: Record<string, string>) =>
  getTrustedClientIdentifier(new Request("https://store.test", { headers }));

// What a visitor could send to pretend to be somebody else.
const forged = {
  "x-forwarded-for": "198.51.100.1",
  "x-real-ip": "198.51.100.2",
  "x-vercel-forwarded-for": "198.51.100.3",
  "x-nf-client-connection-ip": "198.51.100.4",
  "cf-connecting-ip": "198.51.100.5",
};

test("an unknown host: the reported address tells visitors apart, but counts as uncertain", () => {
  const visitor = "unverified:203.0.113.7";
  assert.equal(identify({ "x-forwarded-for": "203.0.113.7" }), visitor);
  assert.equal(identify({ "x-forwarded-for": "203.0.113.7, 198.51.100.9, 10.0.0.4" }), visitor);
  assert.equal(identify({ "x-real-ip": "203.0.113.7" }), visitor);
  assert.equal(identify({ "x-forwarded-for": "198.51.100.9", "do-connecting-ip": "203.0.113.7" }), visitor, "DigitalOcean");
  assert.equal(identify({ "x-forwarded-for": "172.70.1.9", "cf-connecting-ip": "203.0.113.7" }), visitor, "Cloudflare");
  // Next.js writes the connection itself when no proxy did. In a container that is the container's network.
  assert.equal(identify({ "x-forwarded-for": "::ffff:172.18.0.1" }), "anonymous");
  assert.equal(identify({}), "anonymous");
});

test("Vercel: only the address written by Vercel counts", () => {
  process.env.VERCEL = "1";
  assert.equal(identify({ ...forged, "x-vercel-forwarded-for": "203.0.113.7" }), "203.0.113.7");
});

test("Netlify: only the address written by Netlify counts", () => {
  process.env.BUILD_PLATFORM = "netlify";
  assert.equal(identify({ ...forged, "x-nf-client-connection-ip": "203.0.113.7" }), "203.0.113.7");
});

test("a build on Netlify remembers the platform for the running site", () => {
  const configFile = path.resolve(__dirname, "../next.config.js");
  const load = () => {
    const require = createRequire(configFile);
    delete require.cache[configFile];
    return require(configFile)(PHASE_PRODUCTION_BUILD);
  };
  assert.equal(load().env.BUILD_PLATFORM, "");
  process.env.NETLIFY = "true";
  assert.equal(load().env.BUILD_PLATFORM, "netlify");
});

test("Coolify: the proxy adds the real address at the end of X-Forwarded-For", () => {
  process.env.COOLIFY_RESOURCE_UUID = "resource";
  assert.equal(identify({ ...forged, "x-forwarded-for": "203.0.113.7" }), "203.0.113.7");
  assert.equal(identify({ ...forged, "x-forwarded-for": "198.51.100.1, 203.0.113.7" }), "203.0.113.7");
  // Only the last entry comes from the proxy. When it is unreadable, the ones before it are no substitute.
  assert.equal(identify({ "x-forwarded-for": "198.51.100.1, unknown" }), "anonymous");
});

test("CLIENT_IP_HEADER names the header of any other proxy", () => {
  process.env.CLIENT_IP_HEADER = "X-Real-IP";
  assert.equal(identify({ ...forged, "x-real-ip": "203.0.113.7" }), "203.0.113.7");
  process.env.CLIENT_IP_HEADER = "x-forwarded-for";
  assert.equal(identify({ "x-forwarded-for": "198.51.100.1, 203.0.113.7" }), "203.0.113.7");
  // A typing mistake must not break sign-up or checkout.
  process.env.CLIENT_IP_HEADER = "x real ip:";
  assert.equal(identify(forged), "anonymous");
});

test("behind Cloudflare visitors are told apart, and its header cannot be forged", () => {
  process.env.COOLIFY_RESOURCE_UUID = "resource";
  const throughCloudflare = (visitor: string) => identify({ "x-forwarded-for": "172.70.1.9", "cf-connecting-ip": visitor });
  assert.equal(throughCloudflare("203.0.113.7"), "203.0.113.7");
  assert.equal(throughCloudflare("203.0.113.8"), "203.0.113.8");
  // The same header from somebody who reaches the server directly.
  assert.equal(identify({ "x-forwarded-for": "203.0.113.9", "cf-connecting-ip": "198.51.100.5" }), "203.0.113.9");
});

test("addresses shared by a proxy or a private network do not identify a visitor", () => {
  process.env.COOLIFY_RESOURCE_UUID = "resource";
  for (const address of ["10.0.1.5", "172.18.0.1", "192.168.1.4", "127.0.0.1", "100.64.0.9", "::1", "fd00::7", "fe80::1", "::ffff:172.18.0.1", "unknown", ""]) {
    assert.equal(identify({ "x-forwarded-for": address }), "anonymous", address);
  }
});

test("one IPv6 network is one visitor, however many addresses it uses", () => {
  process.env.VERCEL = "1";
  const from = (address: string) => identify({ "x-vercel-forwarded-for": address });
  assert.equal(from("2001:db8:1:2:aaaa::1"), "2001:db8:1:2::/64");
  assert.equal(from("2001:db8:1:2:bbbb:0:0:2"), "2001:db8:1:2::/64");
  assert.equal(from("2001:db8::1"), "2001:db8:0:0::/64");
  assert.notEqual(from("2001:db8:1:3::1"), from("2001:db8:1:2::1"));
  assert.equal(from("::ffff:203.0.113.7"), "203.0.113.7");
});
