# Online store with an admin panel

A complete online store. Customers find a product, pay by card and get an email with their order. You run products, stock, orders and refunds from one admin panel.

**[Live demo](https://neo-e-commerce.vercel.app)** (storefront only) · **[Get this website](https://www.ownyourwebsite.app/websites/e-commerce-shop)** · **[Setup guide](https://www.ownyourwebsite.app/help)**

<p>
  <img src="docs/images/home.jpg" width="49%" alt="Home page with a banner and product cards">
  <img src="docs/images/product.jpg" width="49%" alt="Product page with a photo, price, quantity and reviews">
  <img src="docs/images/admin-orders.png" width="49%" alt="Admin panel: list of orders with status, total and tracking number">
  <img src="docs/images/admin-analytics.png" width="49%" alt="Admin panel: revenue, refunds, average order and sales by day">
</p>

*Top: what customers see. Bottom: the admin panel. The data is invented.*

## Full or Lite

| | Full (this page) | [Lite](https://github.com/thebusdriverbucky-max/neo-ecommerce-template/tree/lite) |
| --- | --- | --- |
| Customers pay | By card, through Stripe | By bank transfer |
| Refunds | In the admin panel | From your bank |
| An unpaid order holds its items | 30 minutes | 7 days |
| Payment provider | Stripe account | Not needed |

## What it does

- **Catalog.** Photos, categories, search, a price filter, reviews and a wishlist.
- **Card payments.** Customers pay on Stripe's secure page, with or without an account in the store.
- **Nothing is sold twice.** An order reserves its items. If nobody pays, they go back on sale.
- **Orders in one window.** Pack, ship, add a tracking number or refund. The customer gets an email when the order is paid, shipped and delivered.
- **Discounts and analytics.** Promo codes, free delivery from the amount you choose, revenue by day.
- **Your brand, no code.** Store name, home page texts, currency, delivery price, countries, FAQ and legal pages are edited in the settings.
- **Ready for phones and search engines.** Every page fits a phone screen, and the sitemap and link previews are built from your products.

## Getting started

1. [Buy a license](https://www.ownyourwebsite.app/websites/e-commerce-shop). The key arrives by email.
2. Follow the [deployment guide](https://www.ownyourwebsite.app/docs/deploy?project=ecommerce). The [environment builder](https://www.ownyourwebsite.app/env-builder?project=ecommerce) helps you collect the settings.
3. Create the admin account **right after the first deploy**, before you share the address: [how and why](docs/deployment.md#admin-account).

Need another design or extra features? [Order a custom version](https://www.ownyourwebsite.app/custom-order).

## Under the hood

Next.js 15 (App Router), React 19, TypeScript, PostgreSQL with Prisma, NextAuth v5 (email and password, optional Google sign-in), Stripe Checkout, Resend, Tailwind CSS.

- **The server sets the price.** Checkout reads prices, stock and discounts from the database again and never trusts a price from the browser.
- **No overselling.** When 150 customers ordered the last 5 pieces at the same moment, exactly 5 were sold. A double click creates one order.
- **Payments are not lost.** Every Stripe webhook is checked by its signature and counted once. A daily job finds payments whose webhook never arrived.
- **Load tested.** One vCPU takes 10 paid orders a second (36,000 an hour) without errors, and 95% of the customers reach the payment page within 0.5 s. [Results and limits](docs/scaling.md)
- **More than 270 tests** run on every push, together with type checks, lint, a production build on PostgreSQL 16 and a check that migrations match the schema.
- **Safe updates.** Migrations run during the deploy, and starter content never overwrites what the owner has edited.

## Documentation

[Deployment](docs/deployment.md) · [Card payments](docs/stripe.md) · [Orders](docs/orders.md) · [Store settings](docs/store.md) · [Discount codes](docs/discounts.md) · [Rate limits](docs/rate-limiting.md) · [Capacity and scaling](docs/scaling.md) · [Upgrading](docs/upgrading.md)

## License and support

The code is open to read, but it is not open source: a website that uses it needs a license. One license covers one website. See [LICENSE](LICENSE).

Questions: [contact form](https://www.ownyourwebsite.app/contact) or [support@ownyourwebsite.app](mailto:support@ownyourwebsite.app).
