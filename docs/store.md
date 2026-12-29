# Store settings

Store name, support email and currency are managed in **Admin → Settings**. The
old `NEXT_PUBLIC_STORE_NAME`, `STORE_SUPPORT_EMAIL`,
`NEXT_PUBLIC_SUPPORT_EMAIL`, `NEXT_PUBLIC_CURRENCY_SYMBOL` and
`NEXT_PUBLIC_GA_ID` environment variables are not read; you can delete them from
your deployment. Links inside emails and the sitemap in `robots.txt` use
`NEXT_PUBLIC_APP_URL`; without it, emails are sent without the "view order"
button.

- **Free-shipping threshold** has three modes: **Disabled** (shipping is always
  charged), **0** (every order ships free) or **an amount** (orders whose items
  subtotal before discounts reaches it ship free).
- **Currency**: changing it relabels existing product prices in the new
  currency; amounts are **not converted**. Existing orders keep the currency
  they were placed in.
- **Countries**: checkout and saved addresses only accept the countries enabled in Settings.
- Settings are validated on the server, and a product price can be at most
  1,000,000 (the largest order total checkout supports).
- Emails are sent with `RESEND_API_KEY` from `EMAIL_FROM`. Resend's default
  `onboarding@resend.dev` sender only delivers to your own Resend account, so
  verify your domain before launch.

Promo codes are described in [Discount codes](discounts.md).

## Products and images

- A product that appears in any order cannot be deleted, so order history stays
  complete. **Archive** it instead: it disappears from the catalog, and its page
  stays reachable (not indexed by search engines) with an "unavailable" notice.
- Images uploaded with the built-in Cloudinary uploader are optimized
  automatically. Any other HTTPS image URL also works and is loaded as-is. To
  optimize another CDN, add its host to `lib/image-hosts.json`, e.g. `{
  "protocol": "https", "hostname": "images.example.com" }`.
- `GET /api/products` without `?page` keeps the old response (a plain array of
  up to 50 products). With `?page=` it returns `{ products, total, page,
  pageSize }`; the storefront and the admin use this paginated form, so catalogs
  larger than 50 products are fully shown.

## Customer accounts and contact form

- Changing the password signs the account out on every device.
- Deleting an account keeps its orders and the addresses they use: they are
  detached from the account and the customer's email is stored on the order, so
  your records stay intact.
- Contact-form messages are emailed to the store email from Settings (or
  `ADMIN_EMAIL` when it is empty) with the visitor's address as Reply-To. The
  form **never sends an automatic reply to the visitor**, and a hidden honeypot
  field plus the rate limit protect it from bots.
