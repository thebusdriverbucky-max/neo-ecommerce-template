# Orders

Open **Admin -> Orders** and press **Manage** on an order. One window shows the
customer, the address, the items and the totals, and lets you move the order
forward, add a tracking number, and cancel or refund it.

| Status | Meaning |
| --- | --- |
| Pending payment | Checkout started; the customer has not paid yet. Stock is reserved. |
| Confirmed | Paid. Stripe's webhook sets this automatically. |
| Processing | Optional: you are packing the order. |
| Shipped | Handed to the carrier. The customer gets an email with the tracking number. |
| Delivered | The customer has the order and gets a delivery email. |
| Cancelled | Closed without a payment; the reserved stock was returned. |
| Partially refunded | Part of the payment was returned; the rest can still be shipped. |
| Refunded | The whole payment was returned to the customer. |

Fulfilment only moves forward, and Processing or Shipped can be skipped (for
example straight to Delivered for in-store pickup).

- **Unpaid orders** (Pending payment) and **free orders** (100% discount, not
  shipped yet) are closed with **Cancel order**, which returns the stock.
- **Paid orders are never "cancelled"**: press **Refund** instead. It returns
  the remaining payment through Stripe and the order becomes Refunded. Before
  the order ships you can also tick **Return the items to stock**. For a
  partial refund use the Stripe Dashboard; the order updates automatically.

An unpaid order keeps its stock for 30 minutes, see
[Unpaid orders and the daily cron](scaling.md#unpaid-orders-and-the-daily-cron).
How payments, late payments and refunds work with Stripe is described in
[Card payments](stripe.md).
