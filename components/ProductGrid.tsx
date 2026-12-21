"use client";

import { useCallback, useState } from "react";
import { ProductCard } from "./ProductCard";
import { ProductModal } from "./ProductModal";
import type { Product } from "@/lib/types";

interface ProductGridProps {
  products: Product[];
}

/** Card grid: 2 / 3 / 4 / 6 cards per row. Clicking a photo or title opens the quick view. */
export function ProductGrid({ products }: ProductGridProps) {
  const [preview, setPreview] = useState<Product | null>(null);
  const closePreview = useCallback(() => setPreview(null), []);

  return (
    <>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 md:grid-cols-4 xl:grid-cols-6">
        {products.map((product) => (
          <ProductCard key={product.id} product={product} onPreview={setPreview} />
        ))}
      </div>
      <ProductModal product={preview} onClose={closePreview} />
    </>
  );
}
