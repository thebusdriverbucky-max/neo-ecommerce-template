# Upgrading an existing store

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

Before you update a store that already takes card payments, read
[Upgrading an existing store](stripe.md#upgrading-an-existing-store) in the Stripe
guide: it concerns orders that are still unpaid.
