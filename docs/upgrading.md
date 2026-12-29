# Upgrading an existing store

This release adds the migration `20261025130000_lite_order_integrity`. The
normal build applies it automatically (`prisma migrate deploy`); no manual
database step is needed. It is additive and repeatable: orders and addresses are
detached instead of deleted with an account, a nullable `checkoutIpHash` column
backs the reservation limit, and the free-shipping threshold may be empty (=
disabled). Existing values are unchanged.

The store now runs on Next.js 15 and React 19. After you pull this release into
an existing copy, run `npm ci` before you start or build it. In pages and API
routes that you added yourself, `params` and `searchParams` are now promises:
write `const { slug } = await params`. `npm run dev` now uses Turbopack: a
`webpack` setting of your own in `next.config.js` does not apply there. The
[Next.js upgrade guide](https://nextjs.org/docs/app/guides/upgrading/version-15)
lists the other changes.

The license and the address of the store now need one setting each:
`LICENSE_KEY` and `NEXT_PUBLIC_APP_URL`. You can delete `LICENSE_SERVER_URL`,
`LICENSE_SERVER_SECRET`, `LICENSE_PRODUCT`, `NEXTAUTH_URL`,
`NEXT_PUBLIC_SITE_URL` and `NEXT_PUBLIC_STORE_URL` from your deployment.

## One database for Lite and Full

The new migration adds missing guest-checkout, bank settings, order lifecycle
and discount fields, plus legacy owner-setup fields retained for schema
compatibility. Historical wishlist rows are copied to the modeled table without
deleting the old table. Existing Stripe columns/tables are retained and ignored
by Lite. New Lite-specific columns are nullable or have backward-compatible
defaults, so Full-style inserts remain possible.

**This is not permission to alternate arbitrary migration histories on one live
database.** Use backups and a disposable copy first. Full and Lite share
historical migrations but have branch-specific later migrations. In particular,
running old Full migrations on a database already initialized by newer Lite can
collide with existing columns. Do not rewrite applied migration checksums or run
a generated destructive schema diff. The tested direction is upgrading legacy
Lite and applying Lite additions to an already-migrated Full database.
Application schemas are compatible subsets, not byte-for-byte identical schemas.

If legacy reviews contain duplicate user/product pairs, migration stops rather
than deleting customer reviews. A maintainer must reconcile those records on a
backup/copy and resolve the failed migration before retrying. Real
shared/production databases are never reset by the test suite.
