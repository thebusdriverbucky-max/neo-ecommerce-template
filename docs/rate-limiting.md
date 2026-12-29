# Rate limits

Registration, sign-in, password reset, the contact form, coupon checks and
checkout are limited per visitor, and a visitor is recognised by IP address.
There is nothing to set up.

| Request | Limit per visitor |
| --- | --- |
| Registration and sign-in | 5 per minute |
| Password reset email | 3 per hour |
| Setting a new password | 10 per hour |
| Contact form | 5 per hour |
| Coupon and discount checks | 15 per hour |
| Reviews (per account) | 10 per hour |
| Wishlist (per account) | 100 per hour |
| Checkout | 50 per minute |

## Visitor IP address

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

## Exact limits across several servers

Without Upstash, every server process counts rate limits in its own memory:
exact on a single server, only approximate on serverless hosting such as Vercel
or Netlify. Partially configured or unavailable configured Redis fails closed.
