import * as React from "react";

/**
 * Run a database read once per page view. Next.js calls the layout, the
 * metadata and the page separately, and without this each of them asks the
 * database for the same row again.
 *
 * Only a page being rendered has such a request scope. API routes, cron jobs
 * and scripts always run the read, so they never see an outdated value. The
 * plain React package used by scripts and tests has no `cache` at all.
 */
export function oncePerRequest<Read extends (...args: any[]) => Promise<unknown>>(read: Read): Read {
  return typeof React.cache === "function" ? React.cache(read) : read;
}
