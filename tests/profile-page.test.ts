import assert from "node:assert/strict";
import test from "node:test";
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
