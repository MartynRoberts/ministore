import { act, fireEvent, render, screen } from "@testing-library/react";
import { ShopProvider, useShop } from "./ShopProvider";
import * as actions from "@/features/shop/actions/shop";
import { emptyShop, quoteBasket, type ShopSession } from "@/features/basket/utils/basket";
import AddToBasketButton from "@/features/basket/components/AddToBasketButton";
import BasketDrawer from "@/features/basket/components/BasketDrawer";

jest.mock("@/features/shop/actions/shop", () => ({
  addToBasket: jest.fn(),
  setBasketQty: jest.fn(),
  toggleFavourite: jest.fn(),
}));
jest.mock("@/lib/analytics", () => ({ trackEvent: jest.fn() }));
jest.mock("@/features/checkout/actions/checkout", () => ({ beginCheckout: jest.fn() }));
jest.mock("next/navigation", () => ({ usePathname: () => "/products" }));

const product = { id: 7, category: "tops", title: "Shirt", image: "/shirt.jpg", price: 60, description: "" };
const variantId = "dummyjson-7-s";

function session(quantity = 0, favourites: number[] = []): ShopSession {
  const shop = emptyShop();
  if (quantity) shop.lines.push({ productId: product.id, variantId, quantity });
  return { basket: quoteBasket(shop, [product]), favourites };
}

function Controls() {
  const { basket, favourites, addToBasket, openBasketDrawer, setQty, toggleFavourite } = useShop();
  return <>
    <button onClick={openBasketDrawer}>Open basket</button>
    <AddToBasketButton onAdd={() => addToBasket(product, variantId)} />
    <button onClick={() => setQty(variantId, 2)}>Increase</button>
    <button onClick={() => setQty(variantId, 0)}>Remove</button>
    <button onClick={() => toggleFavourite(product.id, product.title)}>{favourites.includes(product.id) ? "Unsave" : "Save"}</button>
    <button onClick={() => toggleFavourite(8, "Linen shirt")}>{favourites.includes(8) ? "Unsave linen" : "Save linen"}</button>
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
  expect(screen.getByRole("button", { name: "Add to basket" })).toHaveAttribute("aria-disabled", "true");

  const confirmed = session(1);
  confirmed.basket = quoteBasket({ ...emptyShop(), lines: confirmed.basket.lines }, [{ ...product, price: 55 }]);
  await act(async () => response.resolve({ ...confirmed, recommendations: [] }));
  expect(screen.getByText("1 items, 5850 pence")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Added" })).toBeInTheDocument();
});

test("opens the drawer immediately and confirms a fast add without showing a loader", async () => {
  const prototype = HTMLDialogElement.prototype;
  Object.defineProperties(prototype, {
    showModal: { configurable: true, value(this: HTMLDialogElement) { this.open = true; } },
    close: { configurable: true, value(this: HTMLDialogElement) { this.open = false; } },
  });
  jest.useFakeTimers();
  try {
    const response = pendingResponse<Awaited<ReturnType<typeof actions.addToBasket>>>();
    jest.mocked(actions.addToBasket).mockReturnValueOnce(response.promise);
    render(<ShopProvider initialSession={session()}><Controls /><BasketDrawer /></ShopProvider>);

    fireEvent.click(screen.getByRole("button", { name: "Add to basket" }));
    expect(screen.getByRole("dialog", { name: "Your basket" })).toBeInTheDocument();
    expect(screen.getByRole("list", { name: "Basket items" })).toHaveTextContent("Shirt");
    expect(screen.getByRole("button", { name: "Checkout" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "View basket (1)" })).toBeDisabled();
    act(() => jest.advanceTimersByTime(100));
    expect(screen.queryByText("Adding to basket…")).not.toBeInTheDocument();

    const recommendation = { ...product, id: 8, title: "Linen shirt" };
    await act(async () => response.resolve({ ...session(1), recommendations: [recommendation] }));
    expect(screen.getByRole("dialog", { name: "Added to basket" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View basket (1)" })).toHaveAttribute("href", "/basket");
    expect(screen.getByRole("button", { name: "Checkout" })).toBeEnabled();
    expect(screen.getByRole("link", { name: "Linen shirt" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Close basket drawer" })).toHaveFocus();

    fireEvent.click(screen.getByRole("button", { name: "Continue shopping" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    act(() => jest.advanceTimersByTime(2000));
    expect(screen.getByRole("button", { name: "Add to basket" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Open basket" }));
    expect(screen.getByRole("dialog", { name: "Your basket" })).toBeInTheDocument();
    expect(screen.getByRole("list", { name: "Basket items" })).toHaveTextContent("Shirt");
    expect(screen.getByText("Delivery calculated at checkout.")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Linen shirt" })).not.toBeInTheDocument();
  } finally {
    jest.useRealTimers();
    Reflect.deleteProperty(prototype, "showModal");
    Reflect.deleteProperty(prototype, "close");
  }
});

test("delays the loading message, rolls back a failed add and permits retry or dismissal", async () => {
  const prototype = HTMLDialogElement.prototype;
  Object.defineProperties(prototype, {
    showModal: { configurable: true, value(this: HTMLDialogElement) { this.open = true; } },
    close: { configurable: true, value(this: HTMLDialogElement) { this.open = false; } },
  });
  jest.useFakeTimers();
  try {
    type AddResult = Awaited<ReturnType<typeof actions.addToBasket>>;
    const initial = pendingResponse<AddResult>();
    const retry = pendingResponse<AddResult>();
    jest.mocked(actions.addToBasket).mockReturnValueOnce(initial.promise).mockReturnValueOnce(retry.promise);
    render(<ShopProvider initialSession={session()}><Controls /><BasketDrawer /></ShopProvider>);

    const add = screen.getByRole("button", { name: "Add to basket" });
    fireEvent.click(add);
    fireEvent.click(add);
    expect(actions.addToBasket).toHaveBeenCalledTimes(1);
    act(() => jest.advanceTimersByTime(249));
    expect(screen.queryByText("Adding to basket…")).not.toBeInTheDocument();
    act(() => jest.advanceTimersByTime(1));
    expect(screen.getByRole("dialog", { name: "Adding to basket…" })).toBeInTheDocument();

    await act(async () => initial.reject(new Error("Could not add this item")));
    expect(screen.getByRole("alert")).toHaveTextContent("Could not add this item");
    expect(screen.getByText("0 items, 0 pence")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(actions.addToBasket).toHaveBeenCalledTimes(2);
    expect(screen.getByText("1 items, 6350 pence")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Close basket drawer" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    await act(async () => retry.resolve({ ...session(1), recommendations: [] }));
    expect(screen.getByText("1 items, 6350 pence")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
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
  expect(screen.getByText("Shirt — added to favourites", { selector: "p" })).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "View favourites" })).toHaveAttribute("href", "/favourites");

  fireEvent.click(screen.getByRole("button", { name: "Unsave" }));
  expect(screen.getByRole("button", { name: "Save" })).toBeInTheDocument();
  await act(async () => unsave.reject(new Error("Could not remove favourite")));
  expect(screen.getByRole("button", { name: "Unsave" })).toBeInTheDocument();
  expect(screen.getByRole("alert")).toHaveTextContent("Could not remove favourite");
  expect(screen.queryByText(/removed from favourites/)).not.toBeInTheDocument();
});

test("previews rapid favourite changes and replaces the previous confirmation", async () => {
  const save = pendingResponse();
  const saveLinen = pendingResponse();
  jest.mocked(actions.toggleFavourite).mockReturnValueOnce(save.promise).mockReturnValueOnce(saveLinen.promise);
  render(<ShopProvider initialSession={session()}><Controls /></ShopProvider>);

  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  fireEvent.click(screen.getByRole("button", { name: "Save linen" }));
  expect(screen.getByRole("button", { name: "Unsave linen" })).toBeInTheDocument();
  expect(actions.toggleFavourite).toHaveBeenCalledTimes(1);

  await act(async () => save.resolve(session(0, [product.id])));
  expect(actions.toggleFavourite).toHaveBeenLastCalledWith(8, true);
  expect(screen.getByText("Shirt — added to favourites", { selector: "p" })).toBeInTheDocument();

  await act(async () => saveLinen.resolve(session(0, [product.id, 8])));
  expect(screen.getByText("Linen shirt — added to favourites", { selector: "p" })).toBeInTheDocument();
  expect(screen.queryByText("Shirt — added to favourites")).not.toBeInTheDocument();
});

test("rolls back a failed favourite while a later save is still pending", async () => {
  const save = pendingResponse();
  const saveLinen = pendingResponse();
  jest.mocked(actions.toggleFavourite).mockReturnValueOnce(save.promise).mockReturnValueOnce(saveLinen.promise);
  render(<ShopProvider initialSession={session()}><Controls /></ShopProvider>);

  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  fireEvent.click(screen.getByRole("button", { name: "Save linen" }));
  await act(async () => save.reject(new Error("Could not save shirt")));
  expect(screen.getByRole("button", { name: "Save" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Unsave linen" })).toBeInTheDocument();
  await act(async () => saveLinen.resolve(session(0, [8])));
});
