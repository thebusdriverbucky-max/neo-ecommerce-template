# Deployment

The [deployment guide](https://www.ownyourwebsite.app/docs/deploy?project=ecommerce)
leads you through hosting step by step. The
[list of settings](https://www.ownyourwebsite.app/docs/env?project=ecommerce) says
where to get each one, and the
[environment builder](https://www.ownyourwebsite.app/env-builder?project=ecommerce)
puts them together. This page explains how the store behaves during and after a
deploy.

## Admin account

The account whose email equals `ADMIN_EMAIL` becomes the admin when it signs
in (the comparison ignores letter case and surrounding spaces). Register, or
sign in with Google, using exactly that email **immediately after the first
deploy**, so nobody else can claim it first.

The admin role is re-checked against the database on every admin request:
if the user is deleted, or is no longer an admin (its role was changed in the
database and `ADMIN_EMAIL` was changed to a different address), the access
ends without waiting for the 30-day session to expire. If someone else gained
admin access to your store, write to
[support](mailto:support@ownyourwebsite.app) and we will help you fix it in the
SQL editor of your database.

## Database

The production `build` command is the only database preparation step required
after configuring the environment variables. It generates Prisma Client,
applies committed migrations with `prisma migrate deploy`, safely creates any
missing baseline store settings and CMS pages, and then builds the application.

The bootstrap is idempotent: repeat deployments do not overwrite store settings
or CMS content edited by the owner. You can run it separately with
`npm run db:bootstrap` (or `npm run db:seed`).

The included legal, privacy, cookie, shipping, return, and refund text is
placeholder content, not business or legal advice. Review and replace it for
your products, providers, operating countries, and actual policies before
accepting orders.

`npm run db:reset-demo` is different: it deletes operational store data and is
only for a disposable local database. It is blocked unless
`ALLOW_DEMO_RESET=true` is explicitly set, and it is never run by `build`.

Use separate Preview and Production databases. Never point a Preview deployment
at the Production database, because every deployment applies migrations to the
database configured for that environment.

`DATABASE_URL` is the pooled runtime connection. `DATABASE_URL_UNPOOLED` is the
direct connection used by Prisma migrations. Both must target the same database,
branch, and schema for the current deployment environment.

## License key

Your `LICENSE_KEY` arrives by email right after the purchase. Paste it into your
environment variables; the license needs no other setting.

The store checks the key with our license server about once an hour. If the
server cannot be reached, the store keeps working. Without a valid key visitors
see the page "License Required" instead of the store.

A license covers one domain: the first real one the store runs on, taken from
`NEXT_PUBLIC_APP_URL`. Test addresses such as `localhost`, `*.vercel.app`
and `*.netlify.app` do not count. Write to support@ownyourwebsite.app to move the
license to another domain.

## Supported versions

Use Node.js 22 (the exact tested release is recorded in `.nvmrc`) and npm 10.
Install the committed dependency graph with `npm ci`; do not replace or omit
`package-lock.json` when deploying the purchased source. The included Template
CI workflow installs from the lockfile, runs tests and TypeScript, rehearses the
production database build contract on PostgreSQL 16, repeats the safe bootstrap,
and rejects migration/schema drift.

## Run it on your computer

You need Node.js 22, a PostgreSQL database for development and a license key.

```sh
cp .env.example .env          # fill in the values, see the comments inside
npm ci                        # after .env: Prisma looks for the file here
npx prisma migrate deploy     # creates the tables
npm run db:bootstrap          # adds the starter settings and pages
npm run dev                   # http://localhost:3000
```

In `.env`, set `NEXT_PUBLIC_APP_URL=http://localhost:3000`. To try card payments,
use the test keys of your Stripe account and run `npm run stripe:listen` in a
second terminal: it passes Stripe's webhooks on to your computer.
