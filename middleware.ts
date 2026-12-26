import NextAuth from 'next-auth';
import { NextResponse, type NextFetchEvent, type NextRequest } from 'next/server';
import { authConfig } from '@/lib/auth.config';
import { isLicensed } from '@/lib/license';

const { auth } = NextAuth(authConfig);

// These work without a license.
const LICENSE_SKIP_PATHS = [
  '/license-required',
  '/api/auth',
  '/api/stripe/webhooks',
  '/_next',
  '/favicon.ico',
];

export default async function middleware(request: NextRequest, event: NextFetchEvent) {
  const { pathname } = request.nextUrl;
  const needsLicense = !LICENSE_SKIP_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`));

  if (needsLicense && !(await isLicensed((work) => event.waitUntil(work)))) {
    const url = request.nextUrl.clone();
    url.pathname = '/license-required';
    return NextResponse.redirect(url);
  }

  // Sends everyone but the admin from /admin to the sign-in page: `authorized` in lib/auth.config.ts.
  return (auth as any)(request);
}

export const config = {
  // Only the Node.js runtime keeps the answer of the license server between visits.
  runtime: 'nodejs',
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|api/stripe/webhooks).*)',
  ],
};
