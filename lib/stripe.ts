import Stripe from "stripe";

export const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  typescript: true,
  // By default the SDK waits 80 seconds per attempt, four minutes in total. A
  // customer is looking at the checkout page, and the stock stays reserved
  // until the call ends. The SDK repeats requests with the same idempotency
  // key, so a slow answer is picked up by the next attempt.
  timeout: 10_000,
  maxNetworkRetries: 2,
});
