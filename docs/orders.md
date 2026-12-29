# Bank-transfer orders

Customers pay by bank transfer (IBAN), not by card. An order never proves that a
payment has arrived.

- Checkout calculates prices, shipping, taxes and discounts on the server. The
  accepted total, currency and bank instructions are saved on the order. Later
  settings changes do not rewrite old payment instructions.
- Stock is reserved for **seven days**. The customer sees an **awaiting
  payment** order with the amount, your bank details and the order number as the
  payment reference, not a payment receipt. They should save the order link;
  guest links are signed and expire after 30 days. Treat a guest link as private
  access to order details.
- To stop abandoned checkouts from blocking your stock, one customer (account or
  email) can hold at most **3** unpaid orders at a time and one network at most
  **20**. Further checkouts get a clear "pay or wait" message.

## Managing orders

Open **Admin → Orders** and press **Manage** on an order. One window shows the
customer, the address, the items and totals (including the discount code), the
bank details the customer received and every action available for that order.

| Status | Meaning |
| --- | --- |
| Pending payment | Order placed, transfer not confirmed yet. Stock is reserved. |
| Confirmed | You confirmed that the payment arrived. |
| Processing | Optional: you are packing the order. |
| Shipped | Handed to the carrier. The customer is emailed, with the tracking number if you entered one. |
| Delivered | The customer has the order and is emailed. |
| Cancelled | Closed without a payment; the reserved stock and a used discount code were released. |
| Refunded | You returned the payment yourself; the order is closed. |

- **Confirm payment received** only after you see the transfer in your bank. The
  window asks you to check the exact amount and reference first. Confirmation
  records its time and administrator and sends the customer a confirmation
  email.
- Fulfilment only moves forward, and Processing or Shipped can be skipped (for
  example straight to Delivered for in-store pickup). The tracking number can be
  added or corrected at any time without changing the status.
- **Unpaid orders** are closed with **Cancel unpaid order**, which returns the
  reserved stock.
- **Paid orders are never cancelled.** The template never moves money: send the
  payment back from your bank, then press **Mark as refunded**. Before the order
  ships you can tick **Return the items to stock**; after shipping the items
  stay out of stock.
- Low-stock alerts are emailed when a payment is confirmed, not for unpaid
  checkouts, so abandoned orders do not use your email quota.

## Late transfers

Unpaid reservations expire after seven days and the order is cancelled
automatically. Expired stock is released when the storefront is read or another
checkout begins, so no scheduler or cron variable is required.

A transfer can still arrive later. Open the order and press **Confirm late
payment**: the items are reserved again if they are in stock and the original
discount is kept, then the order is Confirmed. If an item has sold out
meanwhile, the confirmation is refused with the product name; contact the
customer and refund or offer a replacement. An order you cancelled by hand
cannot be confirmed later.

## Emails

Order placed, payment confirmed, shipped, delivered, cancelled and refunded
emails are sent after the change is saved (automatic expiry sends none). When
the provider is busy the store tries again for a few seconds. An email that
still cannot be sent never undoes an order: the log says `Order email was not
sent` with the order id, and nothing sends it later. The admin order and the
customer's order link are the source of truth.
