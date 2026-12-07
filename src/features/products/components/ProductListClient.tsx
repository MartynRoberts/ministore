"use client";

import type { CatalogueResult, CatalogueQuery } from "@/features/products/utils/catalogue-query";
import { useProductFilters } from "@/features/products/hooks/useProductFilters";
import { useShop } from "@/features/shop/providers/ShopProvider";
import ProductCard from "./ProductCard";

import ProductSortSelect from "./ProductSortSelect";
import Pagination from "@/components/Pagination";
import { Select } from "@/components/ui/FormControls";
import { PageContainer } from "@/components/ui/Layout";
import { LoadingIndicator } from "@/components/ui/LoadingIndicator";

type Props = {
  result: CatalogueResult;
  query: CatalogueQuery;
};

export default function ProductListClient({ result, query }: Props) {
  const { favourites, addToBasket, toggleFavourite } = useShop();

  const { search, category, sort, favouritesOnly } = query;
  const { items: pagedResults, page: clampedPage, totalPages, total: resultsCount } = result;
  const { updateParam, pending } = useProductFilters();

  const sortOptions = [
    { id: "relevance", name: "Relevance" },
    { id: "low-high", name: "Price: low to high" },
    { id: "high-low", name: "Price: high to low" },
    { id: "a-z", name: "Name: A to Z" },
    { id: "z-a", name: "Name: Z to A" },
  ];

  return (
    <PageContainer>
      <div className="mb-6">
        <h1 className="text-3xl font-bold">
          {category ? `${category.replaceAll("-", " ").replace(/\b\w/g, letter => letter.toUpperCase())} products` : search ? `Search results for “${search}”` : "Shop all products"}
        </h1>
        <p className="mt-2 text-text-muted">Browse and compare products, prices and availability.</p>
      </div>
      <fieldset
        disabled={pending}
        className="mb-4 grid grid-cols-2 items-center gap-3 sm:grid-cols-[auto_1fr_auto]"
      >
        <Select
          aria-label="Category"
          value={category}
          onChange={(event) => updateParam("category", event.target.value)}
          className="col-start-1 row-start-2 w-full sm:row-start-1 sm:w-auto"
        >
          <option value="">All categories</option>
          {category && !result.facets.categories.some(facet => facet.value === category) && <option value={category}>{category} (0)</option>}
          {result.facets.categories.map(facet => <option key={facet.value} value={facet.value}>{facet.value.replaceAll("-", " ")} ({facet.count})</option>)}
        </Select>

        <div className="col-span-2 row-start-1 flex min-h-6 items-center gap-2 sm:col-span-1 sm:col-start-2">
          <p className="m-0 text-sm text-text-muted sm:text-base">{resultsCount} results</p>
          <LoadingIndicator active={pending} label="Updating products" />
        </div>

        <div className="col-start-2 row-start-2 min-w-0 sm:col-start-3 sm:row-start-1">
          <ProductSortSelect
            sortOptions={sortOptions}
            value={sort}
            onChange={(value: string) => updateParam("sort", value)}
          />
        </div>
      </fieldset>
      {pagedResults.length === 0 &&
        (favouritesOnly ? (
          <p>
            {favourites.length === 0
              ? "You have not set any products as favourites yet."
              : "No favourites match your filters."}
          </p>
        ) : (
          <>
            <h3>
              No matching products found
              {search && <span> for &quot;{search}&quot;</span>}
              {category && <span> in {category} category</span>}
            </h3>
            <p>Try adjusting your search or filters.</p>
          </>
        ))}

      {pagedResults.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {pagedResults.map((p, index) => (
            <ProductCard
              key={p.id}
              product={p}
              preloadImage={index === 0}
              headingLevel={2}
              isFavourite={favourites.includes(p.id)}
              onToggleFavourite={toggleFavourite}
              onAddToBasket={addToBasket}
            />
          ))}
        </div>
      )}

      <fieldset disabled={pending}><Pagination page={clampedPage} totalPages={totalPages} updateParam={updateParam} /></fieldset>
    </PageContainer>
  );
}
