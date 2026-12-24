// app/(shop)/products/[slug]/page.tsx

import { db } from "@/lib/db";
import { oncePerRequest } from "@/lib/once-per-request";
import { notFound } from "next/navigation";
import { ProductCard } from "@/components/shop/product-card";
import { AddToCartButton } from "@/components/shop/add-to-cart-button";
import { formatPrice } from "@/lib/utils";
import { Star } from "lucide-react";
import { ProductReviews } from "@/components/shop/product-reviews";
import { WishlistButton } from "@/components/ui/WishlistButton";
import { ProductDescription } from "@/components/shop/ProductDescription";
import { ProductGallery } from "@/components/shop/ProductGallery";
import { releaseExpiredReservationsForStorefront } from "@/lib/reservation-cleanup";
import { forBrowser } from "@/lib/product-catalog";

interface ProductPageProps {
  params: Promise<{
    slug: string;
  }>;
}

// Shared by the page and its metadata.
const getProductBySlug = oncePerRequest((slug: string) =>
  db.product.findUnique({ where: { slug } })
);

export async function generateMetadata({ params }: ProductPageProps) {
  const { slug } = await params;
  const product = await getProductBySlug(slug);

  if (!product) {
    return {
      title: "Product Not Found",
    };
  }

  return {
    title: product.name,
    description: product.description,
    // Archived products stay reachable (order history links) but must not be indexed.
    ...(product.isArchived ? { robots: { index: false, follow: false } } : {}),
    openGraph: {
      title: product.name,
      description: product.description,
      images: [
        {
          url: product.image,
          alt: product.name,
        },
      ],
    },
  };
}

export default async function ProductPage({ params }: ProductPageProps) {
  await releaseExpiredReservationsForStorefront();
  const { slug } = await params;
  const product = await getProductBySlug(slug);

  if (!product) {
    notFound();
  }

  // Get related products from same category
  const relatedProducts = await db.product.findMany({
    where: {
      category: product.category,
      isArchived: false,
      id: {
        not: product.id,
      },
    },
    take: 4,
  });

  return (
    <div className="container mx-auto px-4 py-8">
      {/* Product Details */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mb-12">
        {/* Product Image / Gallery */}
        <ProductGallery
          mainImage={product.image}
          images={product.images as string[]}
          alt={product.name}
        />

        {/* Product Info */}
        <div className="space-y-6">
          <div>
            <p className="text-sm text-gray-500 dark:text-gray-400">
              {product.category}
            </p>
            <h1 className="text-2xl font-bold text-gray-900 dark:text-white break-words whitespace-pre-wrap">
              {product.name}
            </h1>
          </div>

          <ProductDescription description={product.description} />

          <p className="text-xl font-semibold text-gray-900 dark:text-white">
            {formatPrice(product.price, product.currency)}
          </p>
          <div className="flex items-center space-x-2">
            <Star className="w-5 h-5 text-yellow-500" />
            <span className="text-sm text-gray-600 dark:text-gray-400">
              {Number(product.rating)} / 5
            </span>
          </div>
          {product.isArchived ? (
            <div
              role="status"
              className="rounded-lg border border-yellow-300 bg-yellow-50 p-4 text-sm text-yellow-800 dark:border-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-200"
            >
              <p className="font-semibold">This product is no longer available</p>
              <p className="mt-1">It has been removed from the store and cannot be purchased.</p>
            </div>
          ) : (
            <AddToCartButton
              product={forBrowser(product)}
              actionElement={<WishlistButton productId={product.id} />}
            />
          )}
        </div>
      </div>

      {/* Reviews */}
      <div className="mb-12">
        <ProductReviews productId={product.id} readOnly={product.isArchived} />
      </div>

      {/* Related Products */}
      <div>
        <h2 className="text-xl font-bold text-gray-900 dark:text-white mb-4">
          Related Products
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {relatedProducts.map((relatedProduct) => (
            <ProductCard key={relatedProduct.id} product={forBrowser(relatedProduct)} />
          ))}
        </div>
      </div>
    </div>
  );
}
