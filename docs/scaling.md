# Capacity and scaling

These numbers come from a load test of a production build in December 2026.
The store ran as one Node.js process limited to one vCPU (half of a physical
core), with PostgreSQL 16 in Docker (4 cores unless noted). Resend was replaced
by a local mock with realistic latency. Treat the results as orders of
magnitude: your hosting, region and traffic will differ.

## Traffic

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

## Data growth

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

## Provider limits you reach first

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

## When a service is down

| Service | What customers see | What happens to orders |
| --- | --- | --- |
| Database | "The store is temporarily unavailable" and a **Try again** button, at once or after 5–10 s if the database accepts connections but does not answer | None are accepted. The store works again as soon as the database does. |
| Resend | The order is placed as usual, but its page appears up to about 5 s later, because the store sends the emails first | Orders go through without emails. The server log says `Order email was not sent` with the order ID. |

## Unpaid orders

An unpaid order holds its stock for seven days. One customer can hold 3 of them
and one network 20: an office or a mobile operator behind a single address
shares that cap. Cancel orders that look wrong in **Admin → Orders** to free
their stock earlier. Expired reservations are released by the next visitor: 100
at once added about 0.1 s to one page view.

## Before you scale

1. Move to paid hosting, database and email plans.
2. Keep the server and the database in the same region, and use the pooled
   connection string for `DATABASE_URL`.
3. On Vercel or Netlify add a firewall rule that limits requests to `/api/` per
   IP address; the built-in limits are only approximate there without Upstash.
