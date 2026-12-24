import assert from "node:assert/strict";
import test from "node:test";
import { createElement, Fragment } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { moduleLoader } from "./helpers/load-module";

const account: Record<string, unknown> = {
  id: "u1", name: "Ann", email: "ann@example.test", role: "CUSTOMER", createdAt: new Date("2026-01-02"),
  password: "$2a$12$secret-hash", resetToken: "secret-reset-token", sessionVersion: 3,
};

// React sends every prop of a client component to the browser, used or not.
test("the profile page sends the browser only what it shows", async () => {
  const ProfileForm = () => null;
  const { default: ProfilePage } = moduleLoader({
    "@/lib/auth": { auth: async () => ({ user: { id: "u1" } }) },
    "@/lib/db": { db: { user: { findUnique: async ({ select }: { select?: Record<string, boolean> }) =>
      Object.fromEntries(Object.entries(account).filter(([field]) => !select || select[field])) } } },
    "next/navigation": { redirect: () => assert.fail("a signed-in customer stays on the page") },
    "@/app/actions/orders": { getMyOrders: async () => [] },
    "@/components/profile/profile-form": { ProfileForm },
    "@/components/profile/order-history": { __esModule: true, default: () => null },
    "./profile-actions": { ProfileActions: () => null },
  })("app/profile/page.tsx");

  const page = await ProfilePage();
  const form = page.props.children.find((child: any) => child?.type === ProfileForm);
  assert.deepEqual(Object.keys(form.props.user).sort(), ["createdAt", "email", "name", "role"]);
});

// A date that differs from the finished page makes React draw the page again.
test("the profile shows the same dates in every time zone", (t) => {
  const zone = process.env.TZ;
  t.after(() => { if (zone === undefined) delete process.env.TZ; else process.env.TZ = zone; });
  const load = moduleLoader({
    "next/navigation": { useRouter: () => ({}) },
    "@/app/profile/actions": {},
    "@/components/ui/Link": { __esModule: true, default: () => null },
  });
  const { ProfileForm } = load("components/profile/profile-form");
  const { default: OrderHistory } = load("components/profile/order-history");
  const createdAt = new Date("2026-01-02T12:30:00Z");
  const html = () => renderToStaticMarkup(createElement(Fragment, null,
    createElement(ProfileForm, { user: { name: "Ann", email: "ann@example.test", role: "CUSTOMER", createdAt } }),
    createElement(OrderHistory, { orders: [{ id: "o1", orderNumber: "#1", total: 10, currency: "USD", status: "PENDING", createdAt }] })));

  process.env.TZ = "UTC";
  const server = html();
  assert.equal(server.match(/1\/2\/2026/g)?.length, 2);
  process.env.TZ = "Pacific/Auckland";
  assert.equal(new Date(createdAt).getDate(), 3, "it is already the next day there");
  assert.equal(html(), server);
});
