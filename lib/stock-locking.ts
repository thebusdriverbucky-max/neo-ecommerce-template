/**
 * Every transaction that changes the stock of several products must touch them
 * in this order. Otherwise two carts holding the same products in a different
 * order each lock one product row and wait for the other, and PostgreSQL has to
 * cancel one of them.
 */
export function inStockLockOrder<T extends { productId: string }>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => (a.productId < b.productId ? -1 : a.productId > b.productId ? 1 : 0));
}

/**
 * True when PostgreSQL cancelled a transaction to break a deadlock. Nothing was
 * written, so the whole transaction can simply run again. Prisma only sometimes
 * maps this to P2034; otherwise the server code 40P01 is part of the message.
 */
export function isDeadlockError(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const { code, message } = error as { code?: unknown; message?: unknown };
  return code === "P2034" || /40P01|deadlock detected/i.test(String(message ?? ""));
}
