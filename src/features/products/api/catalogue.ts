import { api } from "@/lib/api";
import { queryCatalogue, type CatalogueQuery } from "@/features/products/utils/catalogue-query";

// Only server pages and route handlers import this service.
export async function searchCatalogue(query: CatalogueQuery, favourites: number[] = []) {
  return queryCatalogue(await api.getProducts(), query, favourites);
}
