import type { NextAuthConfig } from "next-auth";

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
        const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
        if (adminEmail && user.email?.trim().toLowerCase() === adminEmail) {
          token.role = "ADMIN";
        }
        token.roleVersion = 1;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id as string;
        session.user.role = token.roleVersion === 1 ? token.role as string : "CUSTOMER";
      }
      return session;
    },
  },
  providers: [], // Providers added in auth.ts
} satisfies NextAuthConfig;
