# E-commerce Lite — bank-transfer store

Products, cart, guest/customer checkout, CMS, discounts and an administration dashboard. **Payment is by bank transfer (IBAN), not Stripe or cards.** Creating an order never proves that a payment has arrived.

## First launch — no terminal required

1. Import the purchased **Lite branch** into your hosting dashboard, choose Node 22 and follow the [deployment guide](https://www.ownyourwebsite.app/docs/deploy).
2. Paste your `LICENSE_KEY` (it arrives by email right after the purchase) and the hosting configuration into the dashboard. Set `ADMIN_EMAIL` to the address you will use for the administrator account. Set `NEXT_PUBLIC_APP_URL` to your actual HTTPS domain.
3. Click **Deploy**. The standard build automatically applies migrations and creates the missing starter CMS pages/settings. It does **not** create demo products, erase orders, or overwrite existing CMS text, visibility, bank details or store settings.
4. Open **Register**, create an account with the exact `ADMIN_EMAIL` address, then sign in. That address receives administrator access. Other registered addresses remain customer accounts.
5. Open **Admin → Settings**. Enter store name, currency, shipping/tax rules and supported countries/categories. Add **IBAN, bank name, account holder and payment instructions** when ready. Checkout also works before an IBAN is configured: the success page shows the editable fallback text from **Payment / fallback instructions** instead of empty bank fields.
6. Add your products and stock. Replace the starter CMS text with your own About, FAQ, support, shipping, returns, privacy, cookie, legal and terms information before accepting orders. Hiding a CMS page hides its public route; it is not replaced with another public policy.
7. Check your public storefront, order total and instructions. Verify a test bank transfer separately with your bank before opening the store to customers.

### Owner access and email

The normalized account address (case-insensitive, with surrounding whitespace ignored) must match `ADMIN_EMAIL`. The match is checked when signing in and while the session is refreshed, like in the Full E-commerce and Taxi templates. Changing `ADMIN_EMAIL` changes which matching account receives administrator access after a redeploy/sign-in. Keep control of that mailbox and hosting configuration.

The administrator role is re-checked against the database whenever a session is used, so a deleted account loses access immediately instead of when its session expires. Administrator accounts cannot be deleted from the profile page. If someone else gained administrator access to your store, contact support at [https://www.ownyourwebsite.app/contact](https://www.ownyourwebsite.app/contact) or support@ownyourwebsite.app and we will help you fix it in your database's SQL editor.

To recover a password, use **Forgot password**. Resend is optional for first-time admin creation, but password recovery and production notifications require working email delivery.

Email can be disabled at runtime without breaking checkout or administrator assignment, but **email is required for password recovery and notifications**. Without delivery, customers must retain their order page link. Do not turn email off if you need those features.

### License

The store checks your `LICENSE_KEY` with our license server about once an hour. If the server cannot be reached, the store keeps working. Without a valid key visitors see the page "License Required" instead of the store.

A license covers one domain: the first real one the store runs on, taken from `NEXT_PUBLIC_APP_URL`. Test addresses such as `localhost`, `*.vercel.app` and `*.netlify.app` do not count. Write to support@ownyourwebsite.app to move the license to another domain.

## Bank-transfer order workflow

- Checkout calculates prices, shipping, taxes and discounts on the server. The accepted total, currency and bank instructions are saved on the order. Later settings changes do not rewrite old payment instructions.
- Stock is reserved for **seven days**. The customer sees an **awaiting payment** order with the amount, your bank details and the order number as the payment reference, not a payment receipt. They should save the order link; guest links are signed and expire after 30 days. Treat a guest link as private access to order details.
- To stop abandoned checkouts from blocking your stock, one customer (account or email) can hold at most **3** unpaid orders at a time and one network at most **20**. Further checkouts get a clear "pay or wait" message.

### Managing orders

Open **Admin → Orders** and press **Manage** on an order. One window shows the customer, the address, the items and totals (including the discount code), the bank details the customer received and every action available for that order.

| Status | Meaning |
| --- | --- |
| Pending payment | Order placed, transfer not confirmed yet. Stock is reserved. |
| Confirmed | You confirmed that the payment arrived. |
| Processing | Optional: you are packing the order. |
| Shipped | Handed to the carrier. The customer is emailed, with the tracking number if you entered one. |
| Delivered | The customer has the order and is emailed. |
| Cancelled | Closed without a payment; the reserved stock and a used discount code were released. |
| Refunded | You returned the payment yourself; the order is closed. |

- **Confirm payment received** only after you see the transfer in your bank. The window asks you to check the exact amount and reference first. Confirmation records its time and administrator and sends the customer a confirmation email.
- Fulfilment only moves forward, and Processing or Shipped can be skipped (for example straight to Delivered for in-store pickup). The tracking number can be added or corrected at any time without changing the status.
- **Unpaid orders** are closed with **Cancel unpaid order**, which returns the reserved stock.
- **Paid orders are never cancelled.** The template never moves money: send the payment back from your bank, then press **Mark as refunded**. Before the order ships you can tick **Return the items to stock**; after shipping the items stay out of stock.
- Low-stock alerts are emailed when a payment is confirmed, not for unpaid checkouts, so abandoned orders do not use your email quota.

### Late transfers

Unpaid reservations expire after seven days and the order is cancelled automatically. Expired stock is released when the storefront is read or another checkout begins, so no scheduler or cron variable is required.

A transfer can still arrive later. Open the order and press **Confirm late payment**: the items are reserved again if they are in stock and the original discount is kept, then the order is Confirmed. If an item has sold out meanwhile, the confirmation is refused with the product name; contact the customer and refund or offer a replacement. An order you cancelled by hand cannot be confirmed later.

### Emails

Order placed, payment confirmed, shipped, delivered, cancelled and refunded emails are sent after the change is saved (automatic expiry sends none). When the provider is busy the store tries again for a few seconds. An email that still cannot be sent never undoes an order: the log says `Order email was not sent` with the order id, and nothing sends it later. The admin order and the customer's order link are the source of truth.

## Store settings

Store name, support email and currency are managed in **Admin → Settings**. The old `NEXT_PUBLIC_STORE_NAME`, `STORE_SUPPORT_EMAIL`, `NEXT_PUBLIC_SUPPORT_EMAIL`, `NEXT_PUBLIC_CURRENCY_SYMBOL` and `NEXT_PUBLIC_GA_ID` environment variables are not read; you can delete them from your deployment. Links inside emails and the sitemap in `robots.txt` use `NEXT_PUBLIC_APP_URL`; without it, emails are sent without the "view order" button.

- **Free-shipping threshold** has three modes: **Disabled** (shipping is always charged), **0** (every order ships free) or **an amount** (orders whose items subtotal before discounts reaches it ship free).
- **Currency**: changing it relabels existing product prices in the new currency; amounts are **not converted**. Existing orders keep the currency they were placed in.
- **Countries**: checkout and saved addresses only accept the countries enabled in Settings.
- Settings are validated on the server, and a product price can be at most 1,000,000 (the largest order total checkout supports).
- Emails are sent with `RESEND_API_KEY` from `EMAIL_FROM`. Resend's default `onboarding@resend.dev` sender only delivers to your own Resend account, so verify your domain before launch.

## Products and images

- A product that appears in any order cannot be deleted, so order history stays complete. **Archive** it instead: it disappears from the catalog, and its page stays reachable (not indexed by search engines) with an "unavailable" notice.
- Images uploaded with the built-in Cloudinary uploader are optimized automatically. Any other HTTPS image URL also works and is loaded as-is. To optimize another CDN, add its host to `lib/image-hosts.json`, e.g. `{ "protocol": "https", "hostname": "images.example.com" }`.
- `GET /api/products` without `?page` keeps the old response (a plain array of up to 50 products). With `?page=` it returns `{ products, total, page, pageSize }`; the storefront and the admin use this paginated form, so catalogs larger than 50 products are fully shown.

## Customer accounts and contact form

- Changing the password signs the account out on every device.
- Deleting an account keeps its orders and the addresses they use: they are detached from the account and the customer's email is stored on the order, so your records stay intact.
- Contact-form messages are emailed to the store email from Settings (or `ADMIN_EMAIL` when it is empty) with the visitor's address as Reply-To. The form **never sends an automatic reply to the visitor**, and a hidden honeypot field plus the rate limit protect it from bots.

## Upgrading an existing Lite store

This release adds the migration `20261025130000_lite_order_integrity`. The normal build applies it automatically (`prisma migrate deploy`); no manual database step is needed. It is additive and repeatable: orders and addresses are detached instead of deleted with an account, a nullable `checkoutIpHash` column backs the reservation limit, and the free-shipping threshold may be empty (= disabled). Existing values are unchanged.

The store now runs on Next.js 15 and React 19. After you pull this release into an existing copy, run `npm ci` before you start or build it. In pages and API routes that you added yourself, `params` and `searchParams` are now promises: write `const { slug } = await params`. `npm run dev` now uses Turbopack: a `webpack` setting of your own in `next.config.js` does not apply there. The [Next.js upgrade guide](https://nextjs.org/docs/app/guides/upgrading/version-15) lists the other changes.

The license and the address of the store now need one setting each: `LICENSE_KEY` and `NEXT_PUBLIC_APP_URL`. You can delete `LICENSE_SERVER_URL`, `LICENSE_SERVER_SECRET`, `LICENSE_PRODUCT`, `NEXTAUTH_URL`, `NEXT_PUBLIC_SITE_URL` and `NEXT_PUBLIC_STORE_URL` from your deployment.

## Redeploys and your data

Redeploying runs the same **create-only initialization**: missing starter pages are created, existing pages and settings are left alone. Blank content saved deliberately stays blank. A hidden page stays hidden. The database is your persistent store; replacing it with an empty database is a new installation, not a redeploy.

Keep database backups. Use separate Preview and Production databases. Never use schema push/reset or demo reset against a store with customer data.

### Existing Lite / shared Full database — maintainer notes

The new migration adds missing guest-checkout, bank settings, order lifecycle and discount fields, plus legacy owner-setup fields retained for schema compatibility. Historical wishlist rows are copied to the modeled table without deleting the old table. Existing Stripe columns/tables are retained and ignored by Lite. New Lite-specific columns are nullable or have backward-compatible defaults, so Full-style inserts remain possible.

**This is not permission to alternate arbitrary migration histories on one live database.** Use backups and a disposable copy first. Full and Lite share historical migrations but have branch-specific later migrations. In particular, running old Full migrations on a database already initialized by newer Lite can collide with existing columns. Do not rewrite applied migration checksums or run a generated destructive schema diff. The tested direction is upgrading legacy Lite and applying Lite additions to an already-migrated Full database. Application schemas are compatible subsets, not byte-for-byte identical schemas.

If legacy reviews contain duplicate user/product pairs, migration stops rather than deleting customer reviews. A maintainer must reconcile those records on a backup/copy and resolve the failed migration before retrying. Real shared/production databases are never reset by the test suite.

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

## Capacity, limits and scaling

These numbers come from a load test of a production build in December 2026.
The store ran as one Node.js process limited to one vCPU (half of a physical
core), with PostgreSQL 16 in Docker (4 cores unless noted). Resend was replaced
by a local mock with realistic latency. Treat the results as orders of
magnitude: your hosting, region and traffic will differ.

### Traffic

- **Pages:** one vCPU serves about 45 page views per second. Every view reads
  current prices and stock from the database (1–4 queries) and takes about
  35 ms of CPU.
- **Orders:** 10 orders per second went through without errors. Customers
  waited 0.15 s, 95% of them less than 0.2 s. One vCPU saturates at about 15
  orders per second. 10 per second is 36,000 per hour, so you reach the
  provider limits below long before this one.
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
  addresses use the firewall of your hosting platform.
- **Product photos on your own server:** Vercel and Netlify resize photos for
  you, on other hosts the store does it. The first request for a photo in a new
  size took about 0.3 s of CPU (photos of 2000 × 2000 px). Later visitors get
  the stored copy.
- **Memory on your own server:** the store used 230 MB after the start, about
  400 MB while it resized photos and 620 MB in the rush of visitors above.
  Building it took 0.9 GB. Give the server at least 2 GB.

### Data growth

- **Products:** with 49,000 products the home page and product pages were as
  fast as with 1,000. The first catalog page took 0.05 s, the last one 0.1 s,
  and a search 0.3 s (0.02 s with 1,000 products, 0.07 s with 10,000).
  `sitemap.xml` is a single file, and search engines accept at most 50,000
  addresses in one.
- **Orders:** each takes about 1.5 KB of database storage, indexes included.
  With 1 million orders a new order is as fast as in an empty store. In the
  admin, the first pages of the order list open in 0.2 s and the last ones in
  4–5 s, analytics in about 1 s, and searching for an order takes 3–7 s because
  it reads every order.
- **The smallest database size** (0.25 CPU, 1 GB RAM) took 5 orders per second
  at normal speed and about 12 at most. Searching 49,000 products took 3 s
  there. With 1 million orders analytics took 12 s and searching for an order
  1.5 minutes.

### Provider limits you reach first

Free plans are fine for a demo. A store that takes daily orders outgrows them
quickly. Limits below are as of December 2026; check each provider's pricing
page.

| Provider | Free plan | What it means for this template |
| --- | --- | --- |
| Resend | 100 emails per day, 3,000 per month, 10 requests per second | A new order sends two emails (customer and store); confirming the payment, shipping and delivery send one more each. The free plan covers about 20–50 orders per day. A refused email is tried three times within a few seconds and is not sent later. 15 orders in the same second lost no emails, 25 lost about a quarter of them. Move to a paid plan (Pro: 50,000 emails per month, no daily cap) before you take daily orders. |
| Neon (PostgreSQL) | 100 compute hours per month, 1 GB storage | The database suspends after 5 minutes without queries. A store that gets visits all day (customers, search crawlers, uptime monitors) keeps it awake: the smallest size running all month uses about 180 compute hours, so compute stops before the month ends. 1 GB holds roughly 600,000 orders. Use a paid plan in production. |
| Vercel | Hobby: non-commercial use only; 1 million function invocations, 4 hours of active CPU and 5,000 image transformations per month | Use Pro or another commercially permitted host for a business. The free plan covers very roughly 250,000 page views a month. Each product photo is prepared in 4–6 sizes, so about 1,000 photos use up the free transformations, and new photos then stop loading. |
| Upstash (optional) | 500,000 commands per month | Only used when you configure it, for exact rate limits across several servers. |

Keep the server and the database in the same region: an order makes about 20
database round trips one after another. With the database 80 ms away an order
took 1.8 s instead of 0.25 s.

### When a service is down

| Service | What customers see | What happens to orders |
| --- | --- | --- |
| Database | "The store is temporarily unavailable" and a **Try again** button, at once or after 5–10 s if the database accepts connections but does not answer | None are accepted. The store works again as soon as the database does. |
| Resend | The order is placed as usual, but its page appears up to about 5 s later, because the store sends the emails first | Orders go through without emails. The server log says `Order email was not sent` with the order ID. |

### Unpaid orders

An unpaid order holds its stock for seven days. One customer can hold 3 of them
and one network 20: an office or a mobile operator behind a single address
shares that cap. Cancel orders that look wrong in **Admin → Orders** to free
their stock earlier. Expired reservations are released by the next visitor: 100
at once added about 0.1 s to one page view.

### Before you scale

1. Move to paid hosting, database and email plans.
2. Keep the server and the database in the same region, and use the pooled
   connection string for `DATABASE_URL`.
3. On Vercel or Netlify add a firewall rule that limits requests to `/api/` per
   IP address; the built-in limits are only approximate there without Upstash.

## Optional services

- Google sign-in appears only when its complete configuration is present.
- Cloudinary upload appears only when cloud and unsigned upload preset are configured. Manual image URLs remain available.
- Without Upstash, every server process counts rate limits in its own memory: exact on a single server, only approximate on serverless hosting such as Vercel or Netlify. Partially configured or unavailable configured Redis fails closed.
- No Stripe keys, webhooks, card-payment setup or cron secret are needed.
- Guest checkout needs no variable of its own: `NEXTAUTH_SECRET` also signs the links that guests get to their orders. If your store already has `GUEST_ORDER_TOKEN_SECRET`, keep it. The links are then signed with that value, and the ones in emails you have already sent stay valid.

## Engineering verification

Runtime/tooling are pinned by [.nvmrc](.nvmrc) and [package.json](package.json). [Template CI](.github/workflows/template-ci.yml) installs the exact lockfile, validates the manifest, runs regression tests, typechecking and lint, and builds against disposable PostgreSQL.

The standard build performs database mutations (migrations plus create-only initialization); do not use it as a harmless smoke test against a real store. Unit/SQL tests use mocks and in-memory PostgreSQL. SQL tests cover fresh migration, preservation of legacy/shared fields and repeatability, but do not prove real bank receipt, email delivery or a browser upload provider integration.

The legacy seed alias now invokes safe bootstrap. Destructive demo reset is a separate maintainer-only action, requires explicit opt-in and is blocked in production. It is never part of deployment. Buyers do not need terminal commands for normal setup.
