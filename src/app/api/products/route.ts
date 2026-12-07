import { searchCatalogue } from "@/features/products/api/catalogue";
import { parseCatalogueQuery } from "@/features/products/utils/catalogue-query";
import { getShopSession } from "@/features/shop/actions/shop";

export async function GET(request: Request) {
  const query = parseCatalogueQuery(new URL(request.url).searchParams);
  try {
    const favourites = query.favouritesOnly ? (await getShopSession()).favourites : [];
    const result = await searchCatalogue(query, favourites);
    return Response.json(result, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return Response.json({ error: "Unable to load products. Please try again." }, { status: 503 });
  }
}
