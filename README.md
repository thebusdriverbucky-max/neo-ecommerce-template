# Neo Ecommerce Template (Main)

A modern, production-ready e-commerce platform built with Next.js, Prisma, Stripe, and NextAuth.

## Features

- 🛍️ **Product Catalog** with advanced search, categories, and filters
- 🛒 **Shopping Cart** with persistent client-side state
- 💳 **Stripe Payment Integration** with automated webhooks and secure checkout
- 🔐 **Authentication** (NextAuth with email and password, plus optional Google sign-in)
- 👤 **User Accounts** to track order history and manage profile details
- 📊 **Admin Dashboard** with real-time analytics, order tracking, and product management
- 🎨 **Clean Tailwind styling**
- 📱 **Fully Responsive** mobile-first user experience
- 📧 **Email Notifications** via Resend for order confirmations and customer updates
- 🔒 **Security-first Architecture** with rate limiting and robust validation

## Getting Started

To set up, run, and deploy this project, please refer to our official guides:

1. **First-Step Guide (Start Here):**  
   [https://www.ownyourwebsite.app/help](https://www.ownyourwebsite.app/help) — Read this first to quickly understand how the template works and get it running.

2. **Deployment Guide:**  
   [https://www.ownyourwebsite.app/docs/deploy](https://www.ownyourwebsite.app/docs/deploy) — Step-by-step instructions on deploying your website to production.

3. **Environment Variables Config:**  
   [https://www.ownyourwebsite.app/docs/env](https://www.ownyourwebsite.app/docs/env) — Information on which environment variables are required and how to obtain them.

4. **Rate Limiting:**
   See [RATE_LIMITING.md](./RATE_LIMITING.md) for the built-in limits, the free
   Vercel WAF setup and the optional Upstash protection layer.

### Supported toolchain

Use Node.js 22 (the exact tested release is recorded in `.nvmrc`) and npm 10.
Install the committed dependency graph with `npm ci`; do not replace or omit
`package-lock.json` when deploying the purchased source. The included Template
CI workflow installs from the lockfile, runs tests and TypeScript, rehearses the
production database build contract on PostgreSQL 16, repeats the safe bootstrap,
and rejects migration/schema drift.

## Database deployment contract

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

## Stripe deployment contract

Card checkout requires `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, and
`STRIPE_DEPLOYMENT_ID`. The deployment ID is not a secret: choose a stable,
unique value for this store, such as `store-yourdomain-com`, and do not reuse it
for another site connected to the same Stripe account. The included Checkout is
server-side and redirects to Stripe's hosted page, so no Stripe publishable key
is required.

The signature-verified `/api/stripe/webhooks` endpoint is the payment source of
truth. The protected `/api/cron/reconcile-orders` job is only a recovery safety
net for delayed or failed webhook delivery. Configure `CRON_SECRET`; the
included Vercel schedule runs once per day and fits Hobby's technical cron
frequency limit. Vercel Hobby is for personal, non-commercial demos and
previews; use a commercially permitted Vercel plan or another suitable host for
a production store. Eligible paid plans may use a more frequent schedule. See
[STRIPE_SETUP.md](./STRIPE_SETUP.md) for the exact event list, shared-account
isolation, and acceptance checks.

## Admin account

The account whose email equals `ADMIN_EMAIL` becomes the admin when it signs
in (the comparison ignores letter case and surrounding spaces). Register, or
sign in with Google, using exactly that email **immediately after the first
deploy**, so nobody else can claim it first.

The admin role is re-checked against the database on every admin request:
if the user is deleted, or is no longer an admin (its role was changed in the
database and `ADMIN_EMAIL` was changed to a different address), the access
ends without waiting for the 30-day session to expire. If someone else gained
admin access to your store, contact support at
[https://www.ownyourwebsite.app/contact](https://www.ownyourwebsite.app/contact)
or support@ownyourwebsite.app and we will help you fix it in the Neon SQL
Editor.

## Store settings

Store name, support email and currency are managed in **Admin -> Settings**.
The old `NEXT_PUBLIC_STORE_NAME`, `STORE_SUPPORT_EMAIL`, `NEXT_PUBLIC_SUPPORT_EMAIL`,
`NEXT_PUBLIC_CURRENCY_SYMBOL` and `NEXT_PUBLIC_GA_ID` environment variables are
not read; you can delete them from your deployment. Emails and prices use the store name from
Settings and the currency stored on each order. Links inside emails use
`NEXT_PUBLIC_APP_URL`; without it, emails are sent without the "view order"
button.

### Free-shipping threshold

In Admin -> Settings the free-shipping threshold has three modes:

- **Disabled** - shipping is always charged.
- **0** - every order ships for free.
- **An amount** - orders at or above that amount (after discounts) ship for free.

### Stripe minimum charge

Stripe refuses card charges below a minimum per currency (for example 0.50 USD
or 0.30 GBP). Checkout rejects a paid total below that minimum with a clear
message instead of failing at Stripe. Free orders (total 0) are not affected.

## Managing orders

Open **Admin -> Orders** and press **Manage** on an order. One window shows the
customer, the address, the items and the totals, and lets you move the order
forward, add a tracking number, and cancel or refund it.

| Status | Meaning |
| --- | --- |
| Pending payment | Checkout started; the customer has not paid yet. Stock is reserved. |
| Confirmed | Paid. Stripe's webhook sets this automatically. |
| Processing | Optional: you are packing the order. |
| Shipped | Handed to the carrier. The customer gets an email with the tracking number. |
| Delivered | The customer has the order and gets a delivery email. |
| Cancelled | Closed without a payment; the reserved stock was returned. |
| Partially refunded | Part of the payment was returned; the rest can still be shipped. |
| Refunded | The whole payment was returned to the customer. |

Fulfilment only moves forward, and Processing or Shipped can be skipped (for
example straight to Delivered for in-store pickup).

- **Unpaid orders** (Pending payment) and **free orders** (100% discount, not
  shipped yet) are closed with **Cancel order**, which returns the stock.
- **Paid orders are never "cancelled"**: press **Refund** instead. It returns
  the remaining payment through Stripe and the order becomes Refunded. Before
  the order ships you can also tick **Return the items to stock**. For a
  partial refund use the Stripe Dashboard; the order updates automatically.

## Product images

Images uploaded with the built-in Cloudinary uploader are optimized
automatically. Any other HTTPS image URL pasted into a product also works; it is
loaded as-is, without optimization. To have another CDN optimized as well, add
its host to `lib/image-hosts.json`:

```json
{ "protocol": "https", "hostname": "images.example.com" }
```

## Visitor IP address

Registration, sign-in, password reset, the contact form, coupon checks and
checkout are limited per visitor, and a visitor is recognised by IP address.
There is nothing to set up:

| Hosting | How the store finds the address |
| --- | --- |
| Vercel, Netlify, Coolify, with or without the Cloudflare proxy | In the header that the platform writes itself, so the address is certain. |
| Your own server or any other platform | In the usual proxy headers, such as `X-Forwarded-For` and `X-Real-IP`. A visitor could make them up, so all visitors together also share one allowance (20 times the limit of one visitor), and the cap on unpaid orders per network is off. |

When these headers hold no address, only the shared allowance applies, and the
server log says `Visitor IP address unknown` once.

**Optional, for your own server.** To make the address certain there too, set the
environment variable `CLIENT_IP_HEADER` to the header in which your proxy writes
it, for example `x-real-ip` for nginx with
`proxy_set_header X-Real-IP $remote_addr;`. In `x-forwarded-for` the last address
is used. Name only a header that your proxy sets on **every** request, and keep
the app's own port closed to the internet. Otherwise a visitor can write that
header and pretend to be somebody else.

## Contact form

Messages from the storefront contact form are emailed to the store email
configured in Admin -> Settings (or `ADMIN_EMAIL` when it is empty), with the
visitor's address set as Reply-To so you can answer directly. The form does
**not** send an automatic reply or confirmation to the visitor, and a hidden
honeypot field plus the rate limit protect it from bots.

## Capacity, limits and scaling

These numbers come from a load test of a production build in December 2026.
The store ran as one Node.js process limited to one vCPU (half of a physical
core), with PostgreSQL 16 in Docker (4 cores unless noted). Stripe and Resend
were replaced by local mocks with realistic latency. Treat the results as
orders of magnitude: your hosting, region and traffic will differ.

### Traffic

- **Pages:** one vCPU serves about 45 page views per second. Every view reads
  current prices and stock from the database (1–3 queries) and takes about
  35 ms of CPU.
- **Orders:** 10 orders per second, all paid at once, went through without
  errors. Customers reached the payment page in 0.4 s, 95% of them within
  0.5 s. One vCPU saturates at about 12 orders per second. 10 per second is
  36,000 per hour, so you reach the provider limits below long before this one.
- **Too many visitors at once:** twice as many as one vCPU can serve, for 20
  seconds, caused no errors. Pages and orders waited in one queue, up to 20 s
  at the end, and were fast again as soon as the rush was over. Vercel and
  Netlify start more copies of the store instead.
- **Last pieces and double clicks:** when 150 customers ordered the last 5
  pieces at the same moment, exactly 5 were sold. A double click creates one
  order.
- **Sign-ins:** each password check takes about 80 ms of CPU. 5 per second go
  unnoticed; 20 per second from different addresses slowed every page to about
  15 s on one vCPU. The built-in limit stops a single visitor. Against many
  addresses use your platform's firewall, see
  [RATE_LIMITING.md](./RATE_LIMITING.md).
- **Product photos on your own server:** Vercel and Netlify resize photos for
  you, on other hosts the store does it. The first request for a photo in a new
  size took about 0.3 s of CPU (photos of 2000 × 2000 px). Later visitors get
  the stored copy.
- **Memory on your own server:** the store used 230 MB after the start, about
  400 MB while it resized photos and 660 MB in the rush of visitors above.
  Building it took 1.1 GB. Give the server at least 2 GB.

### Data growth

- **Products:** with 49,000 products the home page and product pages were as
  fast as with 1,000. The first catalog page took 0.05 s, the last one 0.1 s,
  and a search 0.3 s (0.02 s with 1,000 products, 0.07 s with 10,000).
  `sitemap.xml` is a single file, and search engines accept at most 50,000
  addresses in one.
- **Orders:** each takes about 1.5 KB of database storage, indexes included.
  With 1 million orders a new order is as fast as in an empty store. In the
  admin, the first pages of the order list open in 0.1 s and the last ones in
  4–5 s, analytics in 0.6 s, and searching for an order takes 4–7 s because it
  reads every order.
- **The smallest database size** (0.25 CPU, 1 GB RAM) took 5 orders per second
  at normal speed and about 11 at most. Searching 49,000 products took 4 s
  there. With 1 million orders analytics took 9 s and searching for an order
  1.5 minutes.

### Provider limits you reach first

Free plans are fine for a demo. A store that takes daily orders outgrows them
quickly. Limits below are as of December 2026; check each provider's pricing
page.

| Provider | Free plan | What it means for this template |
| --- | --- | --- |
| Resend | 100 emails per day, 3,000 per month, 10 requests per second | A paid order sends two emails (customer and store), shipping and delivery one more each, so the free plan covers about 25–50 orders per day. A refused email is tried three times within a few seconds and is not sent later. 15 orders paid in the same second lost no emails, 25 lost about a third of them. Move to a paid plan (Pro: 50,000 emails per month, no daily cap) before you take daily orders. |
| Neon (PostgreSQL) | 100 compute hours per month, 1 GB storage | The database suspends after 5 minutes without queries. A store that gets visits all day (customers, search crawlers, uptime monitors) keeps it awake: the smallest size running all month uses about 180 compute hours, so compute stops before the month ends. 1 GB holds roughly 600,000 orders. Use a paid plan in production. |
| Vercel | Hobby: non-commercial use only; 1 million function invocations, 4 hours of active CPU and 5,000 image transformations per month; cron once a day | Use Pro or another commercially permitted host for a business. The free plan covers very roughly 250,000 page views a month. Each product photo is prepared in 4–6 sizes, so about 1,000 photos use up the free transformations, and new photos then stop loading. |
| Stripe | Live mode: 100 requests per second | One Checkout Session per order, so this is not a practical limit. Do not load-test against Stripe. |
| Upstash (optional) | 500,000 commands per month | Only used when you configure it, for exact rate limits across several servers. |

Keep the server and the database in the same region: an order makes about 16
database round trips one after another. With the database 80 ms away an order
took 1.7 s instead of 0.45 s.

### When a service is down

| Service | What customers see | What happens to orders |
| --- | --- | --- |
| Database | "The store is temporarily unavailable" and a **Try again** button, at once or after 5–10 s if the database accepts connections but does not answer | None are accepted. The store works again as soon as the database does. |
| Stripe | "Payment initialization failed" after about 1 s, or after about 30 s if Stripe does not answer at all; the form stays filled in | The order is cancelled and its stock is returned. The customer can press the button again later. |
| Resend | Nothing unusual | Orders and payments go through without emails. The server log says `Order email was not sent` with the order ID. |

### Unpaid orders and the daily cron

An unpaid order holds its stock for 30 minutes, then Stripe's
`checkout.session.expired` webhook returns it. If that webhook is missed, the
daily run of `/api/cron/reconcile-orders` does it. One run works for up to 45 s
and closed 250 abandoned orders in 24 s; the rest waits for the next run.

### Before you scale

1. Move to paid hosting, database and email plans.
2. Keep the server and the database in the same region, and use the pooled
   connection string for `DATABASE_URL`.
3. Register the Stripe webhook with every event listed in
   [STRIPE_SETUP.md](./STRIPE_SETUP.md); the cron is only a backup.
4. On Vercel add the firewall rule from [RATE_LIMITING.md](./RATE_LIMITING.md).

## Upgrading

This release adds a database migration. `npm run build` applies it
automatically (`prisma migrate deploy`), so no manual database step is needed.

- Orders are now kept when a customer deletes their account: they are detached
  from the account (the customer's email is stored on the order) so refunds and
  accounting records stay intact.
- Order numbers now come from an atomic per-year counter, which prevents
  duplicate numbers under concurrent checkouts.

The store now runs on Next.js 15 and React 19. After you pull this release into an
existing copy, run `npm ci` before you start or build it. In pages and API
routes that you added yourself, `params` and `searchParams` are now promises:
write `const { slug } = await params`. `npm run dev` now uses Turbopack: a
`webpack` setting of your own in `next.config.js` does not apply there. The
[Next.js upgrade guide](https://nextjs.org/docs/app/guides/upgrading/version-15)
lists the other changes.

`GUEST_ORDER_TOKEN_SECRET` is no longer in `.env.example`: `NEXTAUTH_SECRET` signs
the links that guests get to their orders. If your store already has the
variable, keep it, so that the links in emails you have already sent stay valid.

The license and the address of the store now need one setting each: `LICENSE_KEY`
and `NEXT_PUBLIC_APP_URL`. You can delete `LICENSE_SERVER_URL`,
`LICENSE_SERVER_SECRET`, `LICENSE_PRODUCT`, `NEXTAUTH_URL`,
`NEXT_PUBLIC_SITE_URL` and `NEXT_PUBLIC_STORE_URL` from your deployment.

## License Configuration

Your `LICENSE_KEY` arrives by email right after the purchase. Paste it into your
environment variables; the license needs no other setting.

The store checks the key with our license server about once an hour. If the
server cannot be reached, the store keeps working. Without a valid key visitors
see the page "License Required" instead of the store.

A license covers one domain: the first real one the store runs on, taken from
`NEXT_PUBLIC_APP_URL`. Test addresses such as `localhost`, `*.vercel.app`
and `*.netlify.app` do not count. Write to support@ownyourwebsite.app to move the
license to another domain.

## Tech Stack

- **Framework:** Next.js (App Router)
- **Database:** PostgreSQL (Neon)
- **ORM:** Prisma
- **Authentication:** NextAuth v5
- **Payments:** Stripe
- **Styling:** Tailwind CSS
- **Email:** Resend
- **Rate Limiting:** built in; Vercel WAF and optional Upstash Redis for exact limits across servers
