// File: components/layout/navbar.tsx

"use client";

import { useSession, signOut } from "next-auth/react";
import Link from "@/components/ui/Link";
import { usePathname } from "next/navigation";
import { useCart } from "@/lib/cart-store";
import { useWishlist } from "@/lib/wishlist-store";
import { ShoppingCart, TextSearch, User, X } from "lucide-react";
import { MobileMenu } from "@/components/layout/mobile-menu";
import { SearchInput } from "@/components/ui/SearchInput";
import { useState, useRef, useEffect, Suspense } from "react";
import { useSettings } from "@/components/providers/settings-provider";
import { storeNameFontSize } from "@/lib/store-name";

export function Navbar() {
  const { settings } = useSettings();
  const storeName = settings?.storeName?.trim() || 'Store';
  const pathname = usePathname();
  const { data: session } = useSession();
  const { getTotalItems } = useCart();
  const { items: wishlistItems } = useWishlist();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const userMenuRef = useRef<HTMLDivElement>(null);

  // The cart is in the browser's storage, which the server cannot read.
  const cartCount = mounted ? getTotalItems() : 0;
  const closeMobileMenu = () => setIsMobileMenuOpen(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Close the mobile menu on every new page, also after the browser's Back button
  useEffect(() => {
    setIsMobileMenuOpen(false);
  }, [pathname]);

  // Close the mobile menu with the Escape key
  useEffect(() => {
    if (!isMobileMenuOpen) return;
    function handleEscape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setIsMobileMenuOpen(false);
      menuButtonRef.current?.focus();
    }
    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
  }, [isMobileMenuOpen]);

  // Close user menu when clicking outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (userMenuRef.current && !userMenuRef.current.contains(event.target as Node)) {
        setIsUserMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  return (
    <nav className="bg-white dark:bg-gray-900 sticky top-0 z-50 shadow-md">
      {/* Equal columns at both sides keep the store name in the middle of the screen. */}
      <div className="container mx-auto grid h-16 grid-cols-[2.75rem_minmax(0,1fr)_2.75rem] items-center gap-2 px-1.5 lg:h-auto lg:grid-cols-[minmax(max-content,1fr)_30%_minmax(0,1fr)] lg:gap-4 lg:px-4 lg:py-4">

        {/* Left: Menu Button (phones, tablets) or Navigation Links (desktop) */}
        <div>
          <button
            ref={menuButtonRef}
            type="button"
            className="flex h-11 w-11 items-center justify-center text-gray-700 dark:text-gray-300 lg:hidden"
            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
            aria-label="Menu and search"
            aria-expanded={isMobileMenuOpen}
            aria-controls="mobile-menu"
          >
            {isMobileMenuOpen ? <X className="w-6 h-6" /> : <TextSearch className="w-6 h-6" />}
          </button>

          <div className="hidden lg:flex gap-6 items-center">
            <Link
              href="/"
              className={`text-lg font-medium transition-colors relative after:absolute after:left-0 after:-bottom-1 after:h-0.5 after:bg-blue-600 after:transition-all after:duration-300 ${pathname === "/"
                ? "text-blue-600 after:w-full"
                : "text-gray-700 dark:text-gray-300 hover:text-blue-600 after:w-0 hover:after:w-full"
                }`}
            >
              Home
            </Link>
            <Link
              href="/products"
              className={`text-lg font-medium transition-colors relative after:absolute after:left-0 after:-bottom-1 after:h-0.5 after:bg-blue-600 after:transition-all after:duration-300 ${pathname.startsWith("/products")
                ? "text-blue-600 after:w-full"
                : "text-gray-700 dark:text-gray-300 hover:text-blue-600 after:w-0 hover:after:w-full"
                }`}
            >
              All Products
            </Link>
            {session?.user?.role === "ADMIN" && (
              <Link
                href="/admin"
                className={`text-lg font-medium transition-colors relative after:absolute after:left-0 after:-bottom-1 after:h-0.5 after:bg-blue-600 after:transition-all after:duration-300 ${pathname.startsWith("/admin")
                  ? "text-blue-600 after:w-full"
                  : "text-gray-700 dark:text-gray-300 hover:text-blue-600 after:w-0 hover:after:w-full"
                  }`}
              >
                Admin
              </Link>
            )}
          </div>
        </div>

        {/* Center: Store Name */}
        <div className="flex justify-center [container-type:inline-size]">
          <Link href="/" onClick={closeMobileMenu} className="flex min-h-11 items-center text-blue-600 lg:min-h-0">
            <span
              className="line-clamp-2 text-balance text-center font-bold leading-[1.15] [overflow-wrap:anywhere] [--max-size:26px] lg:[--max-size:30px]"
              style={{ fontSize: storeNameFontSize(storeName) }}
            >
              {storeName}
            </span>
          </Link>
        </div>

        {/* Right: Search + Cart + Auth */}
        <div className="flex gap-4 items-center justify-end">
          <Suspense fallback={<div className="hidden lg:block flex-1 max-w-80 h-10 bg-gray-100 rounded-full animate-pulse" />}>
            <SearchInput className="hidden lg:block flex-1 max-w-80" />
          </Suspense>

          <Link
            href="/cart"
            onClick={closeMobileMenu}
            aria-label={cartCount > 0 ? `Cart, items: ${cartCount}` : "Cart"}
            className="relative flex h-11 w-11 items-center justify-center text-gray-700 dark:text-gray-300 hover:text-blue-600 transition-colors lg:h-7 lg:w-7"
          >
            <ShoppingCart className="w-6 h-6 lg:w-7 lg:h-7" />
            {cartCount > 0 && (
              <span className="absolute right-0 top-0.5 lg:-right-2 lg:-top-2 bg-red-600 text-white text-xs rounded-full w-5 h-5 flex items-center justify-center font-medium">
                {cartCount > 99 ? '99+' : cartCount}
              </span>
            )}
          </Link>

          <div className="relative hidden lg:block" ref={userMenuRef}>
            <button
              type="button"
              onClick={() => setIsUserMenuOpen(!isUserMenuOpen)}
              aria-label="Account"
              aria-expanded={isUserMenuOpen}
              className="flex items-center justify-center w-10 h-10 rounded-full bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors"
            >
              <User className="w-6 h-6 text-gray-700 dark:text-gray-300" />
            </button>

            {/* User Dropdown */}
            {isUserMenuOpen && (
              <div className="absolute right-0 mt-2 w-48 bg-white dark:bg-gray-800 rounded-md shadow-lg py-1 border border-gray-200 dark:border-gray-700">
                {session ? (
                  <>
                    <Link
                      href="/profile"
                      className="block px-4 py-2 text-base text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700"
                      onClick={() => setIsUserMenuOpen(false)}
                    >
                      My Profile
                    </Link>
                    <Link
                      href="/wishlist"
                      className="flex items-center justify-between px-4 py-2 text-base text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700"
                      onClick={() => setIsUserMenuOpen(false)}
                    >
                      <span>My Wishlist</span>
                      {mounted && wishlistItems.length > 0 && (
                        <span className="bg-red-600 text-white text-xs rounded-full w-5 h-5 flex items-center justify-center font-medium">
                          {wishlistItems.length > 9 ? '9+' : wishlistItems.length}
                        </span>
                      )}
                    </Link>
                    {session.user.role === "ADMIN" && (
                      <Link
                        href="/admin"
                        className="block px-4 py-2 text-base text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700"
                        onClick={() => setIsUserMenuOpen(false)}
                      >
                        Admin
                      </Link>
                    )}
                    <button
                      onClick={() => signOut()}
                      className="block w-full text-left px-4 py-2 text-base text-red-600 hover:bg-gray-100 dark:hover:bg-gray-700"
                    >
                      Sign Out
                    </button>
                  </>
                ) : (
                  <>
                    <Link
                      href={`/login?callbackUrl=${pathname}`}
                      className="block px-4 py-2 text-base text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700"
                      onClick={() => setIsUserMenuOpen(false)}
                    >
                      Sign In
                    </Link>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {isMobileMenuOpen && <MobileMenu id="mobile-menu" onClose={closeMobileMenu} />}
    </nav>
  );
}
