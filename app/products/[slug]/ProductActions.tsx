"use client";

import { useState } from "react";
import { useShop } from "@/app/ShopProvider";

import { getVariants, type BasketProduct } from "@/lib/basket";
import { Button } from "@/components/ui/Button";
import AddToBasketButton from "@/components/AddToBasketButton";
import { HeartIcon } from "@/components/ui/HeartIcon";

export default function ProductActions({
  product,
  available = true,
}: {
  product: BasketProduct;
  available?: boolean;
}) {
  const { addToBasket, toggleFavourite, favourites, pending } = useShop();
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

        <Button
          variant="secondary"
          size="icon"
          disabled={pending}
          onClick={() => toggleFavourite(product.id)}
          aria-label={
            isFavourite ? "Remove from favourites" : "Add to favourites"
          }
          className="group/favourite mb-8 h-14 w-14"
        >
          <HeartIcon
            filled={isFavourite}
            className={`h-7 w-7 ${isFavourite ? "text-danger" : "text-text-muted group-hover/favourite:fill-current group-hover/favourite:text-on-primary"}`}
          />

          <span className="sr-only">
            {isFavourite ? "Remove from favourites" : "Add to favourites"}
          </span>
        </Button>
      </div>
    </div>
  );
}
