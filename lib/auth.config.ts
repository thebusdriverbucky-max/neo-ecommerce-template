import type { NextAuthConfig } from "next-auth";

/**
 * True when the email equals ADMIN_EMAIL (trimmed, case-insensitive).
 * Must stay free of Node/DB dependencies: this file also runs in the edge
 * middleware.
 */
export function isAdminEmail(email: string | null | undefined): boolean {
  const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  if (!adminEmail || !email) return false;
  return email.trim().toLowerCase() === adminEmail;
}

export const authConfig = {
  // Auth.js trusts the host by itself only on Vercel and Cloudflare Pages. This
  // makes sign-in work on Netlify, Coolify and any other host with no extra
  // variable. Auth URLs still come from NEXTAUTH_URL, not the Host header.
  trustHost: true,
  pages: {
    signIn: "/login",
    error: "/login?error=true",
  },
  callbacks: {
    authorized({ auth, request: { nextUrl } }) {
      const isLoggedIn = !!auth?.user;
      const isOnAdmin = nextUrl.pathname.startsWith("/admin");

      if (isOnAdmin) {
        if (isLoggedIn && auth?.user?.role === "ADMIN") return true;
        return false; // Redirect unauthenticated users to login page
      }
      return true;
    },
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.role = user.role || "CUSTOMER";

        // Securely assign ADMIN role only during initial authentication
        if (isAdminEmail(user.email)) {
          token.role = "ADMIN";
        }
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id as string;
        session.user.role = token.role as string;
      }
      return session;
    },
  },
  providers: [], // Providers added in auth.ts
} satisfies NextAuthConfig;