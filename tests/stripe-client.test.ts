import assert from "node:assert/strict";
import test from "node:test";
import type Stripe from "stripe";
import { moduleLoader } from "./helpers/load-module";

test("a customer waits about half a minute at most when Stripe does not answer", () => {
  let config: Stripe.StripeConfig = {};
  moduleLoader({
    stripe: class { constructor(_key: string, options: Stripe.StripeConfig) { config = options; } },
  })("lib/stripe.ts");

  // Without these settings the SDK makes three attempts of 80 seconds.
  const { timeout = 80_000, maxNetworkRetries = 2 } = config;
  assert.ok(timeout * (1 + maxNetworkRetries) <= 35_000, `${1 + maxNetworkRetries} attempts of ${timeout} ms`);
  assert.ok(maxNetworkRetries > 0, "one dropped connection must not cost a sale");
});
