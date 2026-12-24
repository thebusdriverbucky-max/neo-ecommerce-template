import assert from "node:assert/strict";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { moduleLoader } from "./helpers/load-module";

const order = {
  id: "o1", orderNumber: "ORD-1", userId: "u1", status: "CONFIRMED", currency: "USD", createdAt: new Date("2026-01-02"),
  subtotal: 10, discountAmount: 0, refundedAmount: 0, tax: 0, shippingCost: 0, total: 10, items: [], shippingAddress: null,
};

// The words were a link inside a button: a click on the rest of the button did nothing.
test("the whole button under a new order leads back to the shop", async () => {
  const { default: OrderPage } = moduleLoader({
    "@/lib/auth": { auth: async () => ({ user: { id: "u1" } }) },
    "@/lib/db": { db: { order: { findUnique: async () => order } } },
    "@/components/ui/StoreImage": {},
    "@/lib/order-confirmation": {},
    "@/lib/stripe": {},
    "@/components/shop/checkout-cart-sync": { CheckoutCartSync: () => null },
  })("app/orders/[id]/page.tsx");

  const html = renderToStaticMarkup(await OrderPage({
    params: Promise.resolve({ id: "o1" }), searchParams: Promise.resolve({ success: "true" }),
  }));

  const [link] = html.match(/<a [^>]*>Continue Shopping<\/a>/) ?? [];
  assert.match(link ?? "", /href="\/products"/);
  assert.match(link ?? "", /h-10 px-4/, "the link itself has the size of the button");
  assert.doesNotMatch(html, /<button/);
});
