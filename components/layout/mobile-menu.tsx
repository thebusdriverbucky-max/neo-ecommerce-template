// File: components/layout/mobile-menu.tsx

"use client";

import type { ReactNode } from "react";
import { useSession, signOut } from "next-auth/react";
import { usePathname } from "next/navigation";
import Link from "@/components/ui/Link";
import { SearchInput } from "@/components/ui/SearchInput";
import { useWishlist } from "@/lib/wishlist-store";

const ROW = "flex min-h-12 w-full items-center justify-between rounded-lg px-2 text-left text-lg font-medium transition-colors active:bg-gray-100 dark:active:bg-gray-800";

interface MobileMenuProps {
  id: string;
  onClose: () => void;
}

/**
 * Everything the header has no room for on phones and tablets. Navbar shows it
 * while the menu is open. It starts below the bar, which is 4rem (`h-16`) high.
 */
export function MobileMenu({ id, onClose }: MobileMenuProps) {
  const pathname = usePathname();
  const { data: session } = useSession();
  const { items: wishlistItems } = useWishlist();

  const row = (href: string, label: ReactNode, isActive = false) => (
    <Link
      href={href}
      onClick={onClose}
      aria-current={isActive ? "page" : undefined}
      className={`${ROW} ${isActive ? "text-blue-600" : "text-gray-700 dark:text-gray-300 hover:text-blue-600"}`}
    >
      {label}
    </Link>
  );

  return (
    <div className="lg:hidden">
      {/* Dims the page behind the menu. A tap on it closes the menu. */}
      <div
        aria-hidden="true"
        onClick={onClose}
        className="fixed inset-x-0 bottom-0 top-16 touch-none bg-black/40 animate-in fade-in duration-200 motion-reduce:animate-none"
      />
      <div
        id={id}
        className="absolute inset-x-0 top-full max-h-[calc(100dvh-4rem)] overflow-y-auto overscroll-contain rounded-b-2xl border-t border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 p-2 shadow-lg animate-in fade-in slide-in-from-top-2 duration-200 motion-reduce:animate-none sm:right-auto sm:w-96 sm:rounded-bl-none"
      >
        <SearchInput className="m-2" onSearch={onClose} />

        {row("/", "Home", pathname === "/")}
        {row("/products", "All Products", pathname.startsWith("/products"))}
        {session?.user?.role === "ADMIN" && row("/admin", "Admin", pathname.startsWith("/admin"))}
        {session && row(
          "/wishlist",
          <>
            My Wishlist
            {wishlistItems.length > 0 && (
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-red-600 text-xs text-white">
                {wishlistItems.length > 9 ? "9+" : wishlistItems.length}
              </span>
            )}
          </>,
          pathname === "/wishlist"
        )}

        <hr className="m-2 border-gray-200 dark:border-gray-700" />

        {session ? (
          <>
            {row("/profile", "My Profile", pathname === "/profile")}
            <button type="button" onClick={() => signOut()} className={`${ROW} text-red-600`}>
              Sign Out
            </button>
          </>
        ) : (
          row(`/login?callbackUrl=${pathname}`, "Sign In")
        )}
      </div>
    </div>
  );
}
