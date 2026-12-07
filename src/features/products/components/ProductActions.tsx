"use client";

import { useState } from "react";
import { useShop } from "@/features/shop/providers/ShopProvider";

import { getVariants, type BasketProduct } from "@/features/basket/utils/basket";
import { Button } from "@/components/ui/Button";
import AddToBasketButton from "@/features/basket/components/AddToBasketButton";
import FavouriteButton from "@/features/favourites/components/FavouriteButton";

export default function ProductActions({
  product,
  available = true,
}: {
  product: BasketProduct;
  available?: boolean;
}) {
  const { addToBasket, toggleFavourite, favourites } = useShop();
  const isFavourite = favourites.includes(product.id);

  const variants = getVariants(product);
  const isClothing = variants.length > 1;

  const [selectedSize, setSelectedSize] = useState<string | null>(null);

  return (
    <div className="mt-4">
      {/* Size selector */}
      {isClothing && (
        <div className="mb-4">
          <p className="mb-2 font-medium">Size</p>

          <div className="flex justify-start gap-2">
            {variants.map(({ id: variantId, label: size }) => {
              const selected = selectedSize === variantId;

              return (
                <Button
                  variant={selected ? "primary" : "secondary"}
                  size="sm"
                  key={size}
                  onClick={() => setSelectedSize(variantId)}
                  className="mb-8 h-10 w-12 px-0"
                >
                  {size}
                </Button>
              );
            })}
          </div>
        </div>
      )}

      {/* Action buttons */}
      <div className="flex items-center gap-3">
        <AddToBasketButton
          size="lg"
          onAdd={() => addToBasket(product, selectedSize ?? variants[0].id)}
          available={available}
          disabled={isClothing && !selectedSize}
          className="mb-8 flex-1"
        />

        <FavouriteButton
          isFavourite={isFavourite}
          onToggle={() => toggleFavourite(product.id, product.title)}
          className="mb-8 h-14 w-14"
          iconClassName="h-7 w-7"
        />
      </div>
    </div>
  );
}
