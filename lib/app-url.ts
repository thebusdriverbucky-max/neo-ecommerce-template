/**
 * Public address of the store without a trailing slash. Buyers fill in
 * NEXT_PUBLIC_APP_URL; NEXTAUTH_URL, the name next-auth knows, works as well.
 * Returns null when it is missing or not an address, so callers leave the link
 * out instead of guessing a domain.
 */
export function getAppBaseUrl(): string | null {
  const address = (process.env.NEXT_PUBLIC_APP_URL || process.env.NEXTAUTH_URL || "").trim();
  return /^https?:\/\/\S+$/i.test(address) && URL.canParse(address) ? address.replace(/\/+$/, "") : null;
}
