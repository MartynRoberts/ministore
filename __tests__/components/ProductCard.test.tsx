import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ProductCard from "@/components/ProductCard";

const product = {
  id: 7,
  title: "Test product",
  description: "A useful product",
  category: "mens-shirts",
  image: "/product.jpg",
  images: ["/product-large.jpg"],
  price: 12.99,
};

describe("ProductCard", () => {
  test("links to product details and formats the price", () => {
    render(<ProductCard product={product} isFavourite={false} onToggleFavourite={jest.fn()} onAddToBasket={jest.fn()} />);
    expect(screen.getByRole("link", { name: /Test product/ })).toHaveAttribute("href", "/products/7");
    expect(screen.getByText("£12.99")).toBeInTheDocument();
    const image = screen.getByRole("img", { name: "Test product" });
    expect(image.getAttribute("src")).toContain("url=%2Fproduct-large.jpg");
    expect(image.getAttribute("srcset")).toContain("url=%2Fproduct-large.jpg");
    expect(image).toHaveAttribute("sizes", expect.stringContaining("25vw"));
  });

  test("dispatches basket and favourite actions for the displayed product", async () => {
    const user = userEvent.setup();
    const onAddToBasket = jest.fn();
    const onToggleFavourite = jest.fn();
    render(<ProductCard product={product} isFavourite={false} onToggleFavourite={onToggleFavourite} onAddToBasket={onAddToBasket} />);

    await user.click(screen.getByRole("button", { name: "Add to basket" }));
    await user.click(screen.getByRole("button", { name: "Add to favourites" }));
    expect(onAddToBasket).toHaveBeenCalledWith(product, "dummyjson-7-s");
    expect(onToggleFavourite).toHaveBeenCalledWith(7, "Test product");
  });

  test("announces the removal action for an existing favourite", () => {
    render(<ProductCard product={product} isFavourite onToggleFavourite={jest.fn()} onAddToBasket={jest.fn()} />);
    const button = screen.getByRole("button", { name: "Remove from favourites" });
    expect(button).toHaveAttribute("aria-pressed", "true");
    expect(button).toHaveAttribute("title", "Remove from favourites");
  });
});
