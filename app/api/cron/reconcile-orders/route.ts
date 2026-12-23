import { db } from "@/lib/db";
import { stripe } from "@/lib/stripe";
import { confirmOrder, handleOrderCancellation } from "@/lib/order-confirmation";
import { isAuthorizedCronRequest } from "@/lib/cron-auth";
import { logger } from "@/lib/logger";
import { getStoreSettings } from "@/lib/store-settings";
import {
  assertCheckoutSessionMatchesOrder,
  assertPaymentIntentMatchesOrder,
  isStripeMetadataForThisDeployment,
} from "@/lib/stripe-payment-integrity";
import type { Prisma, StoreSettings } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import Stripe from "stripe";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

const WEBHOOK_GRACE_MS = 10 * 60 * 1000;
const NO_SESSION_GRACE_MS = 45 * 60 * 1000;
// No new order is started after this, so the last ones finish before the
// platform stops the function.
const TIME_BUDGET_MS = 45 * 1000;
const ORDERS_PER_QUERY = 50;
// Stripe accepts about 25 requests per second for one kind of request.
const PARALLEL_ORDERS = 4;
// The request that creates an order opens its Checkout Session right after.
const SESSION_SEARCH_BEFORE_SECONDS = 60;
const SESSION_SEARCH_AFTER_SECONDS = 15 * 60;
const MAX_SESSIONS_PER_SEARCH = 2000;

const PENDING_ORDER_FIELDS = {
  id: true,
  createdAt: true,
  stripeCheckoutSessionId: true,
  stripePaymentIntentId: true,
  total: true,
  currency: true,
} satisfies Prisma.OrderSelect;
type PendingOrder = Prisma.OrderGetPayload<{ select: typeof PENDING_ORDER_FIELDS }>;

function getStripeErrorCode(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null || !("code" in error)) return undefined;
  const code = (error as { code?: unknown }).code;
  return typeof code === "string" ? code : undefined;
}

/**
 * All unpaid orders placed before `cutoff`, newest first. An order that fails
 * on every run (for example after moving to another Stripe account) stays
 * PENDING, so it must not stand in front of the orders that can be resolved.
 */
async function* pendingOrders(cutoff: Date) {
  let last: { id: string; createdAt: Date } | undefined;
  while (true) {
    const orders: PendingOrder[] = await db.order.findMany({
      where: {
        status: "PENDING",
        createdAt: { lt: cutoff },
        ...(last && {
          OR: [{ createdAt: { lt: last.createdAt } }, { createdAt: last.createdAt, id: { lt: last.id } }],
        }),
      },
      select: PENDING_ORDER_FIELDS,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: ORDERS_PER_QUERY,
    });
    yield* orders;
    if (orders.length < ORDERS_PER_QUERY) return;
    last = orders[orders.length - 1];
  }
}

/**
 * Finds a session that Stripe created but the order never recorded, because
 * the server stopped between the two steps.
 */
async function findUnrecordedSession(order: PendingOrder): Promise<Stripe.Checkout.Session | null> {
  const orderedAt = Math.floor(order.createdAt.getTime() / 1000);
  const sessions = stripe.checkout.sessions.list({
    limit: 100,
    created: { gte: orderedAt - SESSION_SEARCH_BEFORE_SECONDS, lte: orderedAt + SESSION_SEARCH_AFTER_SECONDS },
  });

  let searched = 0;
  for await (const session of sessions) {
    if (session.metadata?.orderId === order.id && isStripeMetadataForThisDeployment(session.metadata)) return session;
    searched += 1;
    // A paid session may be further down the list, so the order must not be
    // treated as abandoned.
    if (searched >= MAX_SESSIONS_PER_SEARCH) throw new Error("Too many Checkout Sessions to search");
  }
  return null;
}

type Outcome = "confirmed" | "cancelled" | "unchanged";

async function reconcileOrder(
  order: PendingOrder,
  storeSettings: StoreSettings | null,
  noSessionCutoff: Date,
): Promise<Outcome> {
  let session: Stripe.Checkout.Session | null = null;

  if (order.stripeCheckoutSessionId) {
    session = await stripe.checkout.sessions.retrieve(order.stripeCheckoutSessionId);
    assertCheckoutSessionMatchesOrder(session, order);
  } else {
    session = await findUnrecordedSession(order);
    if (session) {
      assertCheckoutSessionMatchesOrder(session, order);
      await db.order.updateMany({
        where: { id: order.id, status: "PENDING", stripeCheckoutSessionId: null },
        data: {
          stripeCheckoutSessionId: session.id,
          ...(typeof session.payment_intent === "string" && { stripePaymentIntentId: session.payment_intent }),
        },
      });
    }
  }

  if (session) {
    if (session.payment_status === "paid") {
      await confirmOrder(order.id, {
        paymentIntentId: typeof session.payment_intent === "string" ? session.payment_intent : order.stripePaymentIntentId,
        checkoutSessionId: session.id,
      }, storeSettings);
      return "confirmed";
    }
    if (session.status !== "expired") return "unchanged";
    return (await handleOrderCancellation(order.id)) ? "cancelled" : "unchanged";
  }

  if (order.stripePaymentIntentId) {
    const paymentIntent = await stripe.paymentIntents.retrieve(order.stripePaymentIntentId);
    assertPaymentIntentMatchesOrder(paymentIntent, order);
    if (paymentIntent.status === "succeeded") {
      await confirmOrder(order.id, { paymentIntentId: order.stripePaymentIntentId }, storeSettings);
      return "confirmed";
    }
  }

  if (order.createdAt >= noSessionCutoff) return "unchanged";
  return (await handleOrderCancellation(order.id)) ? "cancelled" : "unchanged";
}

export async function GET(request: NextRequest) {
  if (!isAuthorizedCronRequest(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const startedAt = Date.now();
  const noSessionCutoff = new Date(startedAt - NO_SESSION_GRACE_MS);

  try {
    const storeSettings = await getStoreSettings();
    const orders = pendingOrders(new Date(startedAt - WEBHOOK_GRACE_MS));
    const summary = { scanned: 0, confirmed: 0, cancelled: 0, unchanged: 0, failed: 0, finished: true };

    const work = async () => {
      for await (const order of orders) {
        summary.scanned += 1;
        try {
          summary[await reconcileOrder(order, storeSettings, noSessionCutoff)] += 1;
        } catch (error) {
          // A Stripe API error is not proof that the order was abandoned. Leave
          // it pending for the next run and alert through structured logs.
          summary.failed += 1;
          logger.error("Order reconciliation failed", {
            orderId: order.id,
            code: getStripeErrorCode(error),
          });
        }
        if (Date.now() - startedAt > TIME_BUDGET_MS) {
          summary.finished = false;
          return;
        }
      }
    };
    await Promise.all(Array.from({ length: PARALLEL_ORDERS }, work));

    const report = summary.finished ? logger.info : logger.warn;
    report(summary.finished ? "Order reconciliation completed" : "Order reconciliation ran out of time; the next run continues", summary);
    return NextResponse.json(summary);
  } catch (error) {
    logger.error("Order reconciliation job failed", { code: getStripeErrorCode(error) });
    return NextResponse.json({ error: "Reconciliation failed" }, { status: 500 });
  }
}
