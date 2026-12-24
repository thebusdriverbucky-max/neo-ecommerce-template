import assert from "node:assert/strict";
import net from "node:net";
import test from "node:test";
import { createRequire } from "node:module";
import { PHASE_PRODUCTION_BUILD, PHASE_PRODUCTION_SERVER } from "next/constants";

const config = createRequire(import.meta.url)("../next.config.js");

test("only the build waits longer for a connection: its font download must not fail while the bundler is busy", () => {
  const standard = net.getDefaultAutoSelectFamilyAttemptTimeout();
  config(PHASE_PRODUCTION_SERVER);
  assert.equal(net.getDefaultAutoSelectFamilyAttemptTimeout(), standard);
  config(PHASE_PRODUCTION_BUILD);
  assert.ok(net.getDefaultAutoSelectFamilyAttemptTimeout() >= 5_000);
});
