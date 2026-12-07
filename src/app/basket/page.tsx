import BasketClient from "@/features/basket/components/BasketClient";
import { api } from "@/lib/api";
import BasketRecommendations from "./BasketRecommendations";

export default async function BasketPage() {
  const products = await api.getProducts();
  return <BasketClient recommendations={<BasketRecommendations products={products.slice(0, 4)} />} />;
}
