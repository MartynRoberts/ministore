"use client";

import React, { createContext, useCallback, useContext, useOptimistic, useRef, useState, useTransition } from "react";
import * as actions from "@/app/actions/shop";
import { MAX_QUANTITY, quoteLine, summariseBasket, type BasketProduct, type DeliveryMethod, type QuotedLine, type ShopSession } from "@/lib/basket";
import { trackEvent, type AnalyticsData } from "@/lib/analytics";

type BasketConfirmation = { line: QuotedLine; recommendations: BasketProduct[] };

type ShopContextValue = ShopSession & {
  addToBasket: (product: BasketProduct, variantId: string) => Promise<boolean>;
  basketConfirmation: BasketConfirmation | null;
  dismissBasketConfirmation: () => void;
  toggleFavourite: (id: number) => void;
  setQty: (variantId: string, quantity: number) => void;
  setDelivery: (method: DeliveryMethod) => void;
  clearFavourites: () => void;
  pending: boolean;
  error: string | null;
};
const ShopContext = createContext<ShopContextValue | null>(null);
type SessionUpdate = (session: ShopSession) => ShopSession;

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
  const [session, updateOptimistically] = useOptimistic(state.session, (current, update: SessionUpdate) => update(current));
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [basketConfirmation, setBasketConfirmation] = useState<BasketConfirmation | null>(null);
  const dismissBasketConfirmation = useCallback(() => setBasketConfirmation(null), []);
  const busy = useRef(false);
  const run = <Result extends ShopSession>(
    action: () => Promise<Result>,
    fallbackMessage: string,
    analytics?: { name: string; data?: AnalyticsData },
    optimisticUpdate?: SessionUpdate,
    onSuccess?: (result: Result) => void,
  ): Promise<boolean> => {
    if (busy.current) return Promise.resolve(false);
    busy.current = true;
    setError(null);
    return new Promise(resolve => startTransition(async () => {
      if (optimisticUpdate) updateOptimistically(optimisticUpdate);
      try {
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
        resolve(false);
      } finally {
        busy.current = false;
      }
    }));
  };
  const value: ShopContextValue = {
    ...session, pending, error, basketConfirmation, dismissBasketConfirmation,
    addToBasket: (product, variantId) => {
      const existing = session.basket.lines.find(line => line.variantId === variantId);
      const quantity = (existing?.quantity ?? 0) + 1;
      const line = quoteLine({ productId: product.id, variantId, quantity }, product);
      const canPreview = line.available && quantity <= MAX_QUANTITY && (existing || session.basket.lines.length < 100);
      return run(
        () => actions.addToBasket(product.id, variantId),
        "We could not add this product. Please try again.",
        { name: "basket_add", data: { product_id: product.id, variant: variantId } },
        canPreview ? current => replaceBasketLine(current, variantId, line) : undefined,
        result => {
          const confirmedLine = result.basket.lines.find(item => item.variantId === variantId);
          if (confirmedLine) setBasketConfirmation({ line: confirmedLine, recommendations: result.recommendations ?? [] });
        },
      );
    },
    toggleFavourite: id => {
      const removing = session.favourites.includes(id);
      run(
        () => actions.toggleFavourite(id),
        "We could not update your favourites. Please try again.",
        { name: removing ? "favourite_remove" : "favourite_add", data: { product_id: id } },
        current => ({
          ...current,
          favourites: removing ? current.favourites.filter(favouriteId => favouriteId !== id) : current.favourites.includes(id) ? current.favourites : [...current.favourites, id],
        }),
      );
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
    setDelivery: method => run(() => actions.setDelivery(method), "We could not update your delivery method. Please try again.", { name: "delivery_select", data: { method } }),
    clearFavourites: () => run(actions.clearFavourites, "We could not clear your favourites. Please try again.", { name: "favourites_clear" }, current => ({ ...current, favourites: [] })),
  };
  return <ShopContext.Provider value={value}>
    {error && <div role="alert" className="fixed bottom-4 left-1/2 z-[100] flex w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 items-start gap-3 rounded-lg border border-danger bg-surface p-4 text-danger shadow-card">
      <svg aria-hidden="true" viewBox="0 0 24 24" className="mt-0.5 h-5 w-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="9"/><path strokeLinecap="round" d="M12 7v6m0 4h.01"/></svg>
      <p className="min-w-0 flex-1 text-sm font-medium">{error}</p>
      <button type="button" aria-label="Dismiss notification" onClick={() => setError(null)} className="-m-2 inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-md hover:bg-danger-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus">
        <svg aria-hidden="true" viewBox="0 0 20 20" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.75"><path strokeLinecap="round" d="m5 5 10 10M15 5 5 15"/></svg>
      </button>
    </div>}
    {children}
  </ShopContext.Provider>;
}
export function useShop() {
  const context = useContext(ShopContext);
  if (!context) throw new Error("useShop must be used inside <ShopProvider>");
  return context;
}
