"use client";

import { Search } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { catalogQueryString, EMPTY_CATALOG_FILTERS, readCatalogState } from "@/lib/product-catalog";

interface SearchInputProps {
  className?: string;
  onSearch?: () => void;
}

export function SearchInput({ className = "", onSearch }: SearchInputProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  // Only the address of the catalogue holds filters. What other pages have there
  // must not travel along, for example the token that opens a guest's order.
  const applied = pathname === "/products" ? readCatalogState(searchParams).filters : EMPTY_CATALOG_FILTERS;
  const [searchQuery, setSearchQuery] = useState(applied.search);
  const lastApplied = useRef(applied.search);

  // Follow the address (Back button, the catalogue's own field, another page),
  // unless the visitor has typed something new in the meantime.
  useEffect(() => {
    const before = lastApplied.current;
    lastApplied.current = applied.search;
    setSearchQuery((text) => (text.trim() === before ? applied.search : text));
  }, [applied.search]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const query = catalogQueryString({ ...applied, search: searchQuery }, 1);
    router.push(query ? `/products?${query}` : "/products");
    onSearch?.();
  };

  return (
    <form role="search" onSubmit={handleSearch} className={`relative ${className}`}>
      <input
        type="search"
        enterKeyHint="search"
        aria-label="Search products"
        placeholder="Search products..."
        value={searchQuery}
        onChange={(e) => setSearchQuery(e.target.value)}
        className="w-full appearance-none pl-10 pr-4 py-2 rounded-full border border-gray-300 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
      />
      <Search className="pointer-events-none absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-4 h-4" />
    </form>
  );
}
