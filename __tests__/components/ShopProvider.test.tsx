import { act, fireEvent, render, screen } from "@testing-library/react";
import { ShopProvider, useShop } from "@/app/ShopProvider";
import * as actions from "@/app/actions/shop";
import { emptyShop, quoteBasket, type ShopSession } from "@/lib/basket";

jest.mock("@/app/actions/shop", () => ({
  addToBasket: jest.fn(),
  setBasketQty: jest.fn(),
  toggleFavourite: jest.fn(),
}));
jest.mock("@/lib/analytics", () => ({ trackEvent: jest.fn() }));

const product = { id: 7, category: "tops", title: "Shirt", image: "/shirt.jpg", price: 60, description: "" };
const variantId = "dummyjson-7-s";

function session(quantity = 0, favourites: number[] = []): ShopSession {
  const shop = emptyShop();
  if (quantity) shop.lines.push({ productId: product.id, variantId, quantity });
  return { basket: quoteBasket(shop, [product]), favourites };
}

function Controls() {
  const { basket, favourites, addToBasket, setQty, toggleFavourite } = useShop();
  return <>
    <button onClick={() => addToBasket(product, variantId)}>Add</button>
    <button onClick={() => setQty(variantId, 2)}>Increase</button>
    <button onClick={() => setQty(variantId, 0)}>Remove</button>
    <button onClick={() => toggleFavourite(product.id)}>{favourites.includes(product.id) ? "Unsave" : "Save"}</button>
    <output>{basket.count} items, {basket.total} pence</output>
  </>;
}

function pendingResponse() {
  let resolve!: (value: ShopSession) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<ShopSession>((accept, decline) => {
    resolve = accept;
    reject = decline;
  });
  return { promise, resolve, reject };
}

test("shows the added item before confirmation and uses the returned server quote", async () => {
  const response = pendingResponse();
  jest.mocked(actions.addToBasket).mockReturnValueOnce(response.promise);
  render(<ShopProvider initialSession={session()}><Controls /></ShopProvider>);

  fireEvent.click(screen.getByRole("button", { name: "Add" }));
  expect(screen.getByText("1 items, 6350 pence")).toBeInTheDocument();

  const confirmed = session(1);
  confirmed.basket = quoteBasket({ ...emptyShop(), lines: confirmed.basket.lines }, [{ ...product, price: 55 }]);
  await act(async () => response.resolve(confirmed));
  expect(screen.getByText("1 items, 5850 pence")).toBeInTheDocument();
});

test("recalculates delivery on quantity change and restores the basket after a failed removal", async () => {
  const increase = pendingResponse();
  const remove = pendingResponse();
  jest.mocked(actions.setBasketQty).mockReturnValueOnce(increase.promise).mockReturnValueOnce(remove.promise);
  render(<ShopProvider initialSession={session(1)}><Controls /></ShopProvider>);

  fireEvent.click(screen.getByRole("button", { name: "Increase" }));
  expect(screen.getByText("2 items, 12000 pence")).toBeInTheDocument();
  await act(async () => increase.resolve(session(2)));

  fireEvent.click(screen.getByRole("button", { name: "Remove" }));
  expect(screen.getByText("0 items, 0 pence")).toBeInTheDocument();
  await act(async () => remove.reject(new Error("Could not remove item")));
  expect(screen.getByText("2 items, 12000 pence")).toBeInTheDocument();
  expect(screen.getByRole("alert")).toHaveTextContent("Could not remove item");
});

test("updates favourites immediately and restores a favourite after a failed removal", async () => {
  const save = pendingResponse();
  const unsave = pendingResponse();
  jest.mocked(actions.toggleFavourite).mockReturnValueOnce(save.promise).mockReturnValueOnce(unsave.promise);
  render(<ShopProvider initialSession={session()}><Controls /></ShopProvider>);

  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  expect(screen.getByRole("button", { name: "Unsave" })).toBeInTheDocument();
  await act(async () => save.resolve(session(0, [product.id])));

  fireEvent.click(screen.getByRole("button", { name: "Unsave" }));
  expect(screen.getByRole("button", { name: "Save" })).toBeInTheDocument();
  await act(async () => unsave.reject(new Error("Could not remove favourite")));
  expect(screen.getByRole("button", { name: "Unsave" })).toBeInTheDocument();
});
