# Online store with payment by bank transfer

A complete online store that needs no payment provider. Customers order and get your bank details, you confirm the payment and ship. Products, stock and orders are run from one admin panel.

**[Live demo](https://neo-e-commerce.vercel.app)** (storefront of the Full version, the design is the same) · **[Get this website](https://www.ownyourwebsite.app/websites/e-commerce-lite)** · **[Setup guide](https://www.ownyourwebsite.app/help)**

<p>
  <img src="docs/images/home.jpg" width="49%" alt="Home page with a banner and product cards">
  <img src="docs/images/product.jpg" width="49%" alt="Product page with a photo, price, quantity and reviews">
  <img src="docs/images/admin-dashboard.png" width="49%" alt="Admin panel: orders waiting for payment, latest orders and products that run out">
  <img src="docs/images/admin-order.png" width="49%" alt="Admin panel: one order with the customer, the items and the bank transfer details">
</p>

*Top: what customers see. Bottom: the admin panel. The data is invented.*

## Lite or Full

| | Lite (this page) | [Full](https://github.com/thebusdriverbucky-max/neo-ecommerce-template) |
| --- | --- | --- |
| Customers pay | By bank transfer | By card, through Stripe |
| Refunds | From your bank | In the admin panel |
| An unpaid order holds its items | 7 days | 30 minutes |
| Payment provider | Not needed | Stripe account |

## What it does

- **Catalog.** Photos, categories, search, a price filter, reviews and a wishlist.
- **Payment by bank transfer.** The customer gets your IBAN, the amount and the order number for the payment reference, on the page and by email. No account in the store is needed.
- **Nothing is sold twice.** An order reserves its items for seven days. If the money does not come, they go back on sale.
- **Orders in one window.** Confirm the payment, pack, ship, add a tracking number. The customer gets an email when the order is placed, paid, shipped and delivered.
- **Discounts.** Promo codes and free delivery from the amount you choose.
- **Your brand, no code.** Store name, home page texts, bank details, currency, delivery price, countries, FAQ and legal pages are edited in the settings.
- **Ready for phones and search engines.** Every page fits a phone screen, and the sitemap and link previews are built from your products.

## Getting started

1. [Buy a license](https://www.ownyourwebsite.app/websites/e-commerce-lite). The key arrives by email.
2. Follow the [deployment guide](https://www.ownyourwebsite.app/docs/deploy?project=ecommerce-lite) and choose the branch `lite`. The [environment builder](https://www.ownyourwebsite.app/env-builder?project=ecommerce-lite) helps you collect the settings.
3. Create the admin account **right after the first deploy**, before you share the address: [first launch, step by step](docs/deployment.md#first-launch).

Need another design or extra features? [Order a custom version](https://www.ownyourwebsite.app/custom-order).

## Under the hood

Next.js 15 (App Router), React 19, TypeScript, PostgreSQL with Prisma, NextAuth v5 (email and password, optional Google sign-in), Resend, Tailwind CSS.

- **The server sets the price.** Checkout reads prices, stock and discounts from the database again and never trusts a price from the browser.
- **No overselling.** When 150 customers ordered the last 5 pieces at the same moment, exactly 5 were sold. A double click creates one order.
- **Late transfers are handled.** Money that comes after seven days can still be accepted: the store reserves the items again, or says which one has sold out.
- **Load tested.** One vCPU takes 10 orders a second (36,000 an hour) without errors, and 95% of the customers wait less than 0.2 s. [Results and limits](docs/scaling.md)
- **More than 240 tests** run on every push, together with type checks, lint, a production build on PostgreSQL 16 and a check with many orders at the same moment.
- **Safe updates.** Migrations run during the deploy, and starter content never overwrites what the owner has edited.

## Documentation

[Deployment](docs/deployment.md) · [Orders and transfers](docs/orders.md) · [Store settings](docs/store.md) · [Discount codes](docs/discounts.md) · [Rate limits](docs/rate-limiting.md) · [Capacity and scaling](docs/scaling.md) · [Upgrading](docs/upgrading.md)

## License and support

The code is open to read, but it is not open source: a website that uses it needs a license. One license covers one website. See [LICENSE](LICENSE).

Questions: [contact form](https://www.ownyourwebsite.app/contact) or [support@ownyourwebsite.app](mailto:support@ownyourwebsite.app).
