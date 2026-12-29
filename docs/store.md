# Store settings

Store name, support email and currency are managed in **Admin -> Settings**.
The old `NEXT_PUBLIC_STORE_NAME`, `STORE_SUPPORT_EMAIL`, `NEXT_PUBLIC_SUPPORT_EMAIL`,
`NEXT_PUBLIC_CURRENCY_SYMBOL` and `NEXT_PUBLIC_GA_ID` environment variables are
not read; you can delete them from your deployment. Emails and prices use the store name from
Settings and the currency stored on each order. Links inside emails use
`NEXT_PUBLIC_APP_URL`; without it, emails are sent without the "view order"
button.

## Free shipping

In Admin -> Settings the free-shipping threshold has three modes:

- **Disabled** - shipping is always charged.
- **0** - every order ships for free.
- **An amount** - orders at or above that amount (after discounts) ship for free.

## Product images

Images uploaded with the built-in Cloudinary uploader are optimized
automatically. Any other HTTPS image URL pasted into a product also works; it is
loaded as-is, without optimization. To have another CDN optimized as well, add
its host to `lib/image-hosts.json`:

```json
{ "protocol": "https", "hostname": "images.example.com" }
```

## Contact form

Messages from the storefront contact form are emailed to the store email
configured in Admin -> Settings (or `ADMIN_EMAIL` when it is empty), with the
visitor's address set as Reply-To so you can answer directly. The form does
**not** send an automatic reply or confirmation to the visitor, and a hidden
honeypot field plus the rate limit protect it from bots.

More about products and pages: [Discount codes](discounts.md) and, for
developers, [Product admin and CMS contracts](admin-products-cms.md).
