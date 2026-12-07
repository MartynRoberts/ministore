"use client";

import React, { createContext, useCallback, useContext, useOptimistic, useRef, useState, useTransition } from "react";
import * as actions from "@/features/shop/actions/shop";
import { MAX_QUANTITY, quoteLine, summariseBasket, type BasketProduct, type QuotedLine, type ShopSession } from "@/features/basket/utils/basket";
import { trackEvent, type AnalyticsData } from "@/lib/analytics";
import FavouriteToast from "@/features/favourites/components/FavouriteToast";

type BasketAdd = { product: BasketProduct; variantId: string };
type BasketDrawerView =
  | { mode: "basket" }
  | ({ mode: "confirmation"; attempt: BasketAdd; line: QuotedLine } & (
    | { status: "pending" }
    | { status: "success"; recommendations: BasketProduct[] }
    | { status: "error"; message: string }
  ));

type ShopContextValue = ShopSession & {
  addToBasket: (product: BasketProduct, variantId: string) => Promise<boolean>;
  basketDrawer: BasketDrawerView | null;
  openBasketDrawer: () => void;
  dismissBasketDrawer: () => void;
  toggleFavourite: (id: number, title?: string) => void;
  setQty: (variantId: string, quantity: number) => void;
  clearFavourites: () => void;
  pending: boolean;
  error: string | null;
};
const ShopContext = createContext<ShopContextValue | null>(null);
type SessionUpdate = (session: ShopSession) => ShopSession;
type FavouriteChange = { id: number; selected: boolean };

function replaceBasketLine(session: ShopSession, variantId: string, line?: QuotedLine): ShopSession {
  const { lines, deliveryMethod } = session.basket;
  const index = lines.findIndex(item => item.variantId === variantId);
  const updated = [...lines];
  if (index >= 0) updated.splice(index, 1, ...(line ? [line] : []));
  else if (line) updated.push(line);
  return { ...session, basket: summariseBasket(updated, deliveryMethod) };
}

export function ShopProvider({ initialSession, children }: { initialSession: ShopSession; children: React.ReactNode }) {
  const [state, setState] = useState({ initialSession, session: initialSession });
  if (state.initialSession !== initialSession) setState({ initialSession, session: initialSession });
  const [optimisticSession, updateOptimistically] = useOptimistic(state.session, (current, update: SessionUpdate) => update(current));
  const [addingLine, setAddingLine] = useState<QuotedLine | null>(null);
  const session = addingLine ? replaceBasketLine(optimisticSession, addingLine.variantId, addingLine) : optimisticSession;
  const [favouriteChanges, setFavouriteChanges] = useState<FavouriteChange[]>([]);
  const favouriteIds = new Set(session.favourites);
  for (const change of favouriteChanges) {
    if (change.selected) favouriteIds.add(change.id);
    else favouriteIds.delete(change.id);
  }
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [favouriteNotice, setFavouriteNotice] = useState<{ id: number; message: string } | null>(null);
  const noticeId = useRef(0);
  const [basketDrawer, setBasketDrawer] = useState<BasketDrawerView | null>(null);
  const openBasketDrawer = () => setBasketDrawer({ mode: "basket" });
  const dismissBasketDrawer = useCallback(() => setBasketDrawer(null), []);
  const mutation = useRef<Promise<void> | null>(null);
  const run = <Result extends ShopSession>(
    action: () => Promise<Result>,
    fallbackMessage: string,
    analytics?: { name: string; data?: AnalyticsData },
    optimisticUpdate?: SessionUpdate,
    onSuccess?: (result: Result) => void,
    queue = false,
    onFailure?: (message: string) => void,
  ): Promise<boolean> => {
    const previousMutation = mutation.current;
    if (previousMutation && !queue) return Promise.resolve(false);
    let complete!: () => void;
    const currentMutation = new Promise<void>(resolve => { complete = resolve; });
    mutation.current = currentMutation;
    setError(null);
    return new Promise(resolve => startTransition(async () => {
      if (optimisticUpdate) updateOptimistically(optimisticUpdate);
      try {
        if (previousMutation) await previousMutation;
        const session = await action();
        setState(previous => ({ ...previous, session }));
        onSuccess?.(session);
        if (analytics) trackEvent(analytics.name, analytics.data);
        resolve(true);
      } catch (caught) {
        const message = caught instanceof Error && caught.message && !caught.message.includes("Server Components render")
          ? caught.message
          : fallbackMessage;
        setError(message);
        onFailure?.(message);
        setFavouriteNotice(null);
        resolve(false);
      } finally {
        if (mutation.current === currentMutation) mutation.current = null;
        complete();
      }
    }));
  };
  const value: ShopContextValue = {
    ...session, favourites: [...favouriteIds], pending, error, basketDrawer, openBasketDrawer, dismissBasketDrawer,
    addToBasket: (product, variantId) => {
      if (mutation.current) return Promise.resolve(false);
      const existing = session.basket.lines.find(line => line.variantId === variantId);
      const quantity = (existing?.quantity ?? 0) + 1;
      const line = quoteLine({ productId: product.id, variantId, quantity }, product);
      const canPreview = line.available && quantity <= MAX_QUANTITY && (existing || session.basket.lines.length < 100);
      const attempt = { product, variantId };
      setBasketDrawer({ mode: "confirmation", status: "pending", attempt, line });
      if (canPreview) setAddingLine(line);
      return run(
        () => actions.addToBasket(product.id, variantId),
        "We could not add this product. Please try again.",
        { name: "basket_add", data: { product_id: product.id, variant: variantId } },
        undefined,
        result => {
          setAddingLine(null);
          const confirmedLine = result.basket.lines.find(item => item.variantId === variantId) ?? line;
          setBasketDrawer(current => current?.mode === "confirmation" && current.attempt === attempt
            ? { ...current, status: "success", line: confirmedLine, recommendations: result.recommendations ?? [] }
            : current);
        },
        false,
        message => {
          setAddingLine(null);
          setBasketDrawer(current => current?.mode === "confirmation" && current.attempt === attempt
            ? { ...current, status: "error", message }
            : current);
        },
      );
    },
    toggleFavourite: (id, title) => {
      const change = { id, selected: !favouriteIds.has(id) };
      setFavouriteChanges(current => [...current, change]);
      void run(
        () => actions.toggleFavourite(id, change.selected),
        "We could not update your favourites. Please try again.",
        { name: change.selected ? "favourite_add" : "favourite_remove", data: { product_id: id } },
        undefined,
        result => {
          const added = result.favourites.includes(id);
          const message = added ? "Added to favourites" : "Removed from favourites";
          setFavouriteNotice({ id: ++noticeId.current, message: title ? `${title} — ${message.toLowerCase()}` : message });
        },
        true,
      ).then(() => setFavouriteChanges(current => current.filter(item => item !== change)));
    },
    setQty: (variantId, quantity) => {
      const line = session.basket.lines.find(item => item.variantId === variantId);
      run(
        () => actions.setBasketQty(variantId, quantity),
        "We could not update this quantity. Please try again.",
        { name: quantity === 0 ? "basket_remove" : "basket_quantity", data: { variant: variantId, quantity } },
        line ? current => replaceBasketLine(current, variantId, quantity ? { ...line, quantity, total: line.unitPrice * quantity } : undefined) : undefined,
      );
    },
    clearFavourites: () => run(actions.clearFavourites, "We could not clear your favourites. Please try again.", { name: "favourites_clear" }, current => ({ ...current, favourites: [] })),
  };
  return <ShopContext.Provider value={value}>
    {error && !(basketDrawer?.mode === "confirmation" && basketDrawer.status === "error") && <div role="alert" className="fixed bottom-4 left-1/2 z-[100] flex w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 items-start gap-3 rounded-lg border border-danger bg-surface p-4 text-danger shadow-card">
      <svg aria-hidden="true" viewBox="0 0 24 24" className="mt-0.5 h-5 w-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="9"/><path strokeLinecap="round" d="M12 7v6m0 4h.01"/></svg>
      <p className="min-w-0 flex-1 text-sm font-medium">{error}</p>
      <button type="button" aria-label="Dismiss notification" onClick={() => setError(null)} className="-m-2 inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-md hover:bg-danger-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus">
        <svg aria-hidden="true" viewBox="0 0 20 20" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.75"><path strokeLinecap="round" d="m5 5 10 10M15 5 5 15"/></svg>
      </button>
    </div>}
    {children}
    <FavouriteToast notice={favouriteNotice} aboveError={Boolean(error)} />
  </ShopContext.Provider>;
}
export function useShop() {
  const context = useContext(ShopContext);
  if (!context) throw new Error("useShop must be used inside <ShopProvider>");
  return context;
}
