"use client";

import ProductCard from "@/features/products/components/ProductCard";
import { useShop } from "@/features/shop/providers/ShopProvider";
import type { Product } from "@/types";

export default function BasketRecommendations({ products }: { products: Product[] }) {
  const { favourites, toggleFavourite, addToBasket } = useShop();
  if (!products.length) return null;

  return (
    <section className="mt-12" aria-labelledby="basket-recommendations-heading">
      <div className="mb-5 flex items-end justify-between gap-4">
        <div>
          <h2 id="basket-recommendations-heading" className="text-2xl font-bold">You might also like</h2>
          <p className="mt-1 text-text-muted">Popular picks from Mini Store</p>
        </div>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {products.map((product, index) => (
          <ProductCard key={product.id} product={product} preloadImage={index === 0} isFavourite={favourites.includes(product.id)} onToggleFavourite={toggleFavourite} onAddToBasket={addToBasket} />
        ))}
      </div>
    </section>
  );
}
