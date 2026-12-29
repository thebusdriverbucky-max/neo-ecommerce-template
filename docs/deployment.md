# Deployment

The [deployment
guide](https://www.ownyourwebsite.app/docs/deploy?project=ecommerce-lite) leads
you through hosting step by step. The [list of
settings](https://www.ownyourwebsite.app/docs/env?project=ecommerce-lite) says
where to get each one, and the [environment
builder](https://www.ownyourwebsite.app/env-builder?project=ecommerce-lite) puts
them together. This page explains how the store behaves during and after a
deploy.

## First launch

No terminal is required.

1. Import the purchased **Lite branch** into your hosting dashboard, choose Node
   22 and follow the [deployment
   guide](https://www.ownyourwebsite.app/docs/deploy?project=ecommerce-lite).
2. Paste your `LICENSE_KEY` (it arrives by email right after the purchase) and
   the hosting configuration into the dashboard. Set `ADMIN_EMAIL` to the
   address you will use for the administrator account. Set `NEXT_PUBLIC_APP_URL`
   to your actual HTTPS domain.
3. Click **Deploy**. The standard build automatically applies migrations and
   creates the missing starter CMS pages/settings. It does **not** create demo
   products, erase orders, or overwrite existing CMS text, visibility, bank
   details or store settings.
4. Open **Register**, create an account with the exact `ADMIN_EMAIL` address,
   then sign in. That address receives administrator access. Other registered
   addresses remain customer accounts.
5. Open **Admin → Settings**. Enter store name, currency, shipping/tax rules and
   supported countries/categories. Add **IBAN, bank name, account holder and
   payment instructions** when ready. Checkout also works before an IBAN is
   configured: the success page shows the editable fallback text from **Payment
   / fallback instructions** instead of empty bank fields.
6. Add your products and stock. Replace the starter CMS text with your own
   About, FAQ, support, shipping, returns, privacy, cookie, legal and terms
   information before accepting orders. Hiding a CMS page hides its public
   route; it is not replaced with another public policy.
7. Check your public storefront, order total and instructions. Verify a test
   bank transfer separately with your bank before opening the store to
   customers.

## Admin account

The normalized account address (case-insensitive, with surrounding whitespace
ignored) must match `ADMIN_EMAIL`. The match is checked when signing in and
while the session is refreshed, like in the Full E-commerce and Taxi templates.
Changing `ADMIN_EMAIL` changes which matching account receives administrator
access after a redeploy/sign-in. Keep control of that mailbox and hosting
configuration.

The administrator role is re-checked against the database whenever a session is
used, so a deleted account loses access immediately instead of when its session
expires. Administrator accounts cannot be deleted from the profile page. If
someone else gained administrator access to your store, write to
[support](mailto:support@ownyourwebsite.app) and we will help you fix it in the
SQL editor of your database.

To recover a password, use **Forgot password**. Resend is optional for
first-time admin creation, but password recovery and production notifications
require working email delivery.

Email can be disabled at runtime without breaking checkout or administrator
assignment, but **email is required for password recovery and notifications**.
Without delivery, customers must retain their order page link. Do not turn email
off if you need those features.

## License key

The store checks your `LICENSE_KEY` with our license server about once an hour.
If the server cannot be reached, the store keeps working. Without a valid key
visitors see the page "License Required" instead of the store.

A license covers one domain: the first real one the store runs on, taken from
`NEXT_PUBLIC_APP_URL`. Test addresses such as `localhost`, `*.vercel.app` and
`*.netlify.app` do not count. Write to support@ownyourwebsite.app to move the
license to another domain.

## Redeploys and your data

Redeploying runs the same **create-only initialization**: missing starter pages
are created, existing pages and settings are left alone. Blank content saved
deliberately stays blank. A hidden page stays hidden. The database is your
persistent store; replacing it with an empty database is a new installation, not
a redeploy.

Keep database backups. Use separate Preview and Production databases. Never use
schema push/reset or demo reset against a store with customer data.

## Optional services

- Google sign-in appears only when its complete configuration is present.
- Cloudinary upload appears only when cloud and unsigned upload preset are
  configured. Manual image URLs remain available.
- No Stripe keys, webhooks, card-payment setup or cron secret are needed.
- Guest checkout needs no variable of its own: `NEXTAUTH_SECRET` also signs the
  links that guests get to their orders. If your store already has
  `GUEST_ORDER_TOKEN_SECRET`, keep it. The links are then signed with that
  value, and the ones in emails you have already sent stay valid.

## Run it on your computer

You need Node.js 22, a PostgreSQL database for development and a license key.

```sh
cp .env.example .env          # fill in the values, see the comments inside
npm ci                        # after .env: Prisma looks for the file here
npx prisma migrate deploy     # creates the tables
npm run db:bootstrap          # adds the starter settings and pages
npm run dev                   # http://localhost:3000
```

In `.env`, set `NEXT_PUBLIC_APP_URL=http://localhost:3000`.

## Engineering verification

Runtime/tooling are pinned by [.nvmrc](../.nvmrc) and
[package.json](../package.json). [Template
CI](../.github/workflows/template-ci.yml) installs the exact lockfile, validates
the manifest, runs regression tests, typechecking and lint, and builds against
disposable PostgreSQL.

The standard build performs database mutations (migrations plus create-only
initialization); do not use it as a harmless smoke test against a real store.
Unit/SQL tests use mocks and in-memory PostgreSQL. SQL tests cover fresh
migration, preservation of legacy/shared fields and repeatability, but do not
prove real bank receipt, email delivery or a browser upload provider
integration.

The legacy seed alias now invokes safe bootstrap. Destructive demo reset is a
separate maintainer-only action, requires explicit opt-in and is blocked in
production. It is never part of deployment. Buyers do not need terminal commands
for normal setup.
