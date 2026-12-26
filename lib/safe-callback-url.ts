/**
 * Where to go after signing in. Anybody can write a link to the sign-in page, so
 * only pages of this site count: not another site and not `javascript:`.
 * `origin` is the address of the page, window.location.origin.
 */
export function safeCallbackUrl(value: string | null, origin: string): string {
  try {
    // Read the value the way the browser will, then keep the full address: a
    // bare path like "//evil.example" would lead to another site.
    const { href } = new URL(value || "/", origin);
    return href.startsWith(`${origin}/`) ? href : "/";
  } catch {
    return "/";
  }
}
