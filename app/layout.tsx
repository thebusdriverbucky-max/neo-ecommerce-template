// File: app/layout.tsx

import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { SessionProvider } from "next-auth/react";
import { ThemeProvider } from "next-themes";
import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { Toaster } from "sonner";
import { CookieBanner } from "@/components/layout/CookieBanner";
import { Analytics } from "@vercel/analytics/react";
import { auth } from "@/lib/auth";
import { db as prisma } from "@/lib/db";
import { getStoreSettings } from "@/lib/store-settings";
import { SettingsProvider } from "@/components/providers/settings-provider";
import { StoreSettingsData } from "@/app/actions/settings";
import { getAppBaseUrl } from "@/lib/app-url";

// Store settings and storefront content are read from PostgreSQL at request
// time. Prevent Next.js from prerendering the whole app during a build when a
// Neon pooler may be temporarily asleep or unavailable.
export const dynamic = "force-dynamic";

const inter = Inter({ subsets: ["latin"] });

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getStoreSettings(prisma);
  const siteName = settings?.storeName || "My Store";
  const siteDescription = settings?.heroSubtitle || "Quality products at great prices";
  const faviconUrl = settings?.faviconUrl || "https://i.imgur.com/udCYp7c.png";
  const ogImageUrl = settings?.ogImageUrl || faviconUrl;
  const siteUrl = getAppBaseUrl();

  return {
    title: {
      default: siteName,
      template: `%s | ${siteName}`,
    },
    description: siteDescription,
    icons: {
      icon: faviconUrl,
    },
    openGraph: {
      type: "website",
      locale: settings?.siteLang === "ru" ? "ru_RU" : "en_US",
      ...(siteUrl ? { url: siteUrl } : {}),
      title: siteName,
      description: siteDescription,
      images: [{ url: ogImageUrl }],
    },
    twitter: {
      card: "summary_large_image",
      title: siteName,
      description: siteDescription,
      images: [ogImageUrl],
    },
  };
}

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [settings, session] = await Promise.all([getStoreSettings(prisma), auth()]);
  const siteLang = settings?.siteLang || "en";

  return (
    // The attribute tells Next.js about the smooth scrolling in globals.css: a new page still opens at its top at once.
    <html lang={siteLang} data-scroll-behavior="smooth" suppressHydrationWarning>
      <body className={inter.className}>
        {/* Without the session here every page view makes the browser ask for it twice. */}
        <SessionProvider session={session}>
          <SettingsProvider initialSettings={settings as unknown as StoreSettingsData}>
            <ThemeProvider attribute="class" defaultTheme="light" forcedTheme="light" enableSystem={false}>
              <div className="flex flex-col min-h-screen">
                <Navbar />
                <main className="flex-1">{children}</main>
                <Footer />
              </div>
              <Toaster />
            </ThemeProvider>
          </SettingsProvider>
        </SessionProvider>
        <CookieBanner />
        {/* Only Vercel has the script. On another host every visit would cost a "not found" page. */}
        {process.env.VERCEL === "1" && <Analytics />}
      </body>
    </html>
  );
}
