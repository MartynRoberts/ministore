import { act, fireEvent, render, screen } from "@testing-library/react";
import { ShopProvider, useShop } from "@/app/ShopProvider";
import * as actions from "@/app/actions/shop";
import { emptyShop, quoteBasket, type ShopSession } from "@/lib/basket";
import AddToBasketButton from "@/components/AddToBasketButton";
import BasketConfirmationDrawer from "@/app/basket/BasketConfirmationDrawer";

jest.mock("@/app/actions/shop", () => ({
  addToBasket: jest.fn(),
  setBasketQty: jest.fn(),
  toggleFavourite: jest.fn(),
}));
jest.mock("@/lib/analytics", () => ({ trackEvent: jest.fn() }));
jest.mock("@/app/actions/checkout", () => ({ beginCheckout: jest.fn() }));
jest.mock("next/navigation", () => ({ usePathname: () => "/products" }));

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
    <AddToBasketButton onAdd={() => addToBasket(product, variantId)} />
    <button onClick={() => setQty(variantId, 2)}>Increase</button>
    <button onClick={() => setQty(variantId, 0)}>Remove</button>
    <button onClick={() => toggleFavourite(product.id)}>{favourites.includes(product.id) ? "Unsave" : "Save"}</button>
    <output>{basket.count} items, {basket.total} pence</output>
  </>;
}

function pendingResponse<Result = ShopSession>() {
  let resolve!: (value: Result) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<Result>((accept, decline) => {
    resolve = accept;
    reject = decline;
  });
  return { promise, resolve, reject };
}

test("shows the added item before confirmation and uses the returned server quote", async () => {
  const response = pendingResponse<Awaited<ReturnType<typeof actions.addToBasket>>>();
  jest.mocked(actions.addToBasket).mockReturnValueOnce(response.promise);
  render(<ShopProvider initialSession={session()}><Controls /></ShopProvider>);

  fireEvent.click(screen.getByRole("button", { name: "Add to basket" }));
  expect(screen.getByText("1 items, 6350 pence")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Adding…" })).toBeInTheDocument();

  const confirmed = session(1);
  confirmed.basket = quoteBasket({ ...emptyShop(), lines: confirmed.basket.lines }, [{ ...product, price: 55 }]);
  await act(async () => response.resolve({ ...confirmed, recommendations: [] }));
  expect(screen.getByText("1 items, 5850 pence")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Added" })).toBeInTheDocument();
});

test("opens the drawer only after confirmation and closes it on request", async () => {
  const prototype = HTMLDialogElement.prototype;
  Object.defineProperties(prototype, {
    showModal: { configurable: true, value(this: HTMLDialogElement) { this.open = true; } },
    close: { configurable: true, value(this: HTMLDialogElement) { this.open = false; } },
  });
  jest.useFakeTimers();
  try {
    const response = pendingResponse<Awaited<ReturnType<typeof actions.addToBasket>>>();
    jest.mocked(actions.addToBasket).mockReturnValueOnce(response.promise);
    render(<ShopProvider initialSession={session()}><Controls /><BasketConfirmationDrawer /></ShopProvider>);

    fireEvent.click(screen.getByRole("button", { name: "Add to basket" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    const recommendation = { ...product, id: 8, title: "Linen shirt" };
    await act(async () => response.resolve({ ...session(1), recommendations: [recommendation] }));
    expect(screen.getByRole("dialog", { name: "Added to basket" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View basket (1)" })).toHaveAttribute("href", "/basket");
    expect(screen.getByRole("button", { name: "Continue to checkout" })).toBeEnabled();
    expect(screen.getByRole("link", { name: "Linen shirt" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Close basket confirmation" })).toHaveFocus();

    fireEvent.click(screen.getByRole("button", { name: "Continue shopping" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    act(() => jest.advanceTimersByTime(2000));
    expect(screen.getByRole("button", { name: "Add to basket" })).toBeInTheDocument();
  } finally {
    jest.useRealTimers();
    Reflect.deleteProperty(prototype, "showModal");
    Reflect.deleteProperty(prototype, "close");
  }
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
