# Rate limiting

The store limits sensitive requests on its own, without any setup:

| Request | Limit per visitor |
| --- | --- |
| Registration and sign-in | 5 per minute |
| Password reset email | 3 per hour |
| Setting a new password | 10 per hour |
| Contact form | 5 per hour |
| Coupon and discount checks | 15 per hour |
| Reviews (per account) | 10 per hour |
| Wishlist (per account) | 100 per hour |
| Checkout | 50 per minute per account or email, 20 per 10 minutes per IP address |

A visitor over the limit gets HTTP 429 and can try again when the window ends.
Visitors are told apart by IP address. This needs no setup, see
[Visitor IP address](#visitor-ip-address).

Without Upstash each server process counts in its own memory. On a single
server (Coolify, your own VPS) the limits are exact and start again after a
restart. On serverless hosting such as Vercel several copies of the app run at
the same time and count separately, so there the limits are only approximate:
add the WAF rule below, and Upstash when you need exact numbers.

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

## On Vercel: one WAF rule

Vercel includes one rate-limit rule per Hobby project. Configure it from the
project dashboard:

1. Open **Firewall** and select **Configure**.
2. Create one custom rule named `API burst protection`.
3. Match requests where the request path starts with `/api/`.
4. Exclude these paths from the rule:
   - `/api/stripe/webhooks`: Stripe signatures and the durable event ledger
     protect this endpoint; Stripe retries must remain deliverable.
   - `/api/cron/reconcile-orders`: this endpoint requires `CRON_SECRET`.
5. Select the **Rate Limit** action.
6. Use a fixed window of 60 seconds, a limit of 120 requests and the IP counting
   key. Start with **Log** while testing, then change the action to the default
   HTTP 429 response.
7. Publish the firewall configuration and verify it in Firewall traffic logs.

This single coarse rule protects API functions from request bursts before they
consume application compute. Adjust the threshold from observed legitimate
traffic; do not lower it blindly on a storefront that performs many API calls.

Vercel tracks WAF counters per region. Hobby supports one rate-limit rule, a
fixed-window algorithm and IP/JA4 counting keys. Check current Vercel plan limits
and pricing before launch because platform allowances can change.

On other hosts you can add an equivalent rule in the hosting provider, reverse
proxy or CDN. It stops floods before they use your server's CPU, which the
built-in limits cannot do.

## Built-in cap on unpaid checkouts (no Upstash needed)

The application also caps how many unpaid checkouts a single IP address can hold
open: at most 5 pending checkouts per 30 minutes. This stops one visitor from
reserving all of your stock with abandoned carts. Only a keyed hash of the
client IP is stored, never the address itself. Completed or expired checkouts
stop counting.

This cap and the checkout limit per IP address work on Vercel, Netlify and
Coolify. On your own server they need the optional `CLIENT_IP_HEADER`, see
[Visitor IP address](#visitor-ip-address).

## Optional advanced layer: Upstash Redis

Set both variables to share the counters between all servers:

```env
UPSTASH_REDIS_REST_URL=https://...
UPSTASH_REDIS_REST_TOKEN=...
```

The limits are the same as in the table above. With Upstash they are exact on
serverless hosting too, and they survive restarts.

Both values must come from the same active Upstash database. If only one value
is supplied, the production application treats the setup as broken and returns
HTTP 503 from protected routes. If both values are absent, the application counts
in memory and does not attempt to contact Redis.

When a configured Upstash service becomes unavailable, Preview and Production
fail closed with HTTP 503 so an attacker cannot disable the application-level
protection by causing a Redis outage. Local development remains usable.

## Recommended production stack

- One server (Coolify, VPS): nothing else is needed; a proxy or CDN rule helps
  against floods.
- Vercel or Netlify: the WAF rule (or its equivalent); add Upstash for exact
  limits.
- Never expose Redis tokens in `NEXT_PUBLIC_*` variables or browser code.
- Do not rate-limit Stripe webhooks so tightly that legitimate retries fail.
- Test HTTP 429 behavior before launch and monitor both firewall and application
  logs after enabling a rule.
