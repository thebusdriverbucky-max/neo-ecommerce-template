import { cache } from "react";

/**
 * Run a database read once per page view. Next.js calls the layout, the
 * metadata and the page separately, and without this each of them asks the
 * database for the same row again.
 *
 * Only a page being rendered has such a request scope. API routes, cron jobs
 * and scripts always run the read, so they never see an outdated value.
 */
export const oncePerRequest = cache;
