import Link from "next/link";
import type { Product } from "@/types";
import { formatGBP } from "../utils/money";
import { Button } from "@/components/ui/Button";
import AddToBasketButton from "@/components/AddToBasketButton";
import { Card } from "@/components/ui/Layout";
import { HeartIcon } from "@/components/ui/HeartIcon";
import { getVariants, type BasketProduct } from "@/lib/basket";
import Image from "next/image";

type Props = {
  product: Product;
  isFavourite: boolean;
  preloadImage?: boolean;
  headingLevel?: 2 | 3;
  onToggleFavourite: (id: number) => void;
  onAddToBasket: (product: BasketProduct, variantId: string) => Promise<boolean> | void;
};

export default function ProductCard({
  product,
  isFavourite,
  preloadImage = false,
  headingLevel = 3,
  onToggleFavourite,
  onAddToBasket,
}: Props) {
  const detailImage = product.images?.[0];
  const displayImage = detailImage ?? product.image;

  return (
    <Card className="flex h-full flex-col p-3 transition hover:border-focus hover:shadow-card focus-within:border-focus focus-within:shadow-card">
      <Link
        href={`/products/${product.id}`}
        data-umami-event="product_select"
        data-umami-event-product-id={product.id}
        data-umami-event-category={product.category}
        className="block text-inherit no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
      >
        <Image
          src={displayImage}
          width={600}
          height={600}
          sizes="(min-width: 1024px) 25vw, (min-width: 640px) 50vw, calc(100vw - 2rem)"
          alt={product.title}
          preload={preloadImage}
          fetchPriority={preloadImage ? "high" : "auto"}
          className="aspect-square w-full object-contain"
        />

        {headingLevel === 2 ? (
          <h2 className="my-2 min-h-[48px]">{product.title}</h2>
        ) : (
          <h3 className="my-2 min-h-[48px]">{product.title}</h3>
        )}

        <p className="font-bold">{formatGBP(product.price)}</p>
      </Link>
      <div className="mt-4 flex gap-2">
        <AddToBasketButton
          className="flex-1"
          onAdd={() => onAddToBasket(product, getVariants(product)[0].id)}
        />
        <Button
          variant="secondary"
          size="icon"
          className="group/favourite"
          onClick={() => onToggleFavourite(product.id)}
          aria-label={
            isFavourite ? "Remove from favourites" : "Add to favourites"
          }
        >
          <HeartIcon
            filled={isFavourite}
            className={`h-6 w-6 ${isFavourite ? "text-danger" : "text-text-muted group-hover/favourite:fill-current group-hover/favourite:text-on-primary"}`}
          />
        </Button>
      </div>
    </Card>
  );
}
