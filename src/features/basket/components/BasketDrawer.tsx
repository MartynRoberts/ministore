"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import AddToBasketButton from "./AddToBasketButton";
import { Button, buttonStyles } from "@/components/ui/Button";
import { StatusMessage } from "@/components/ui/Layout";
import { Spinner } from "@/components/ui/LoadingIndicator";
import { getVariants, MAX_QUANTITY } from "@/features/basket/utils/basket";
import { formatMoney } from "@/utils/money";
import { useShop } from "@/features/shop/providers/ShopProvider";
import CheckoutButton from "@/features/checkout/components/CheckoutButton";
import styles from "./BasketDrawer.module.css";

export default function BasketDrawer() {
  const { basket, basketDrawer, dismissBasketDrawer, addToBasket, setQty, pending, error } = useShop();
  const dialog = useRef<HTMLDialogElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const pathname = usePathname();
  const openedOn = useRef(pathname);
  const confirmation = basketDrawer?.mode === "confirmation" ? basketDrawer : null;
  const pendingAttempt = confirmation?.status === "pending" ? confirmation.attempt : null;
  const [slowAttempt, setSlowAttempt] = useState<typeof pendingAttempt>(null);
  const showLoading = pendingAttempt !== null && slowAttempt === pendingAttempt;

  useEffect(() => {
    if (!pendingAttempt) return;
    const timer = setTimeout(() => setSlowAttempt(pendingAttempt), 250);
    return () => clearTimeout(timer);
  }, [pendingAttempt]);

  const closeDrawer = useCallback(() => {
    const panel = dialog.current;
    if (!panel?.open || panel.hasAttribute("data-closing")) return;
    panel.setAttribute("data-closing", "");
    const finish = () => {
      panel.close();
      panel.removeAttribute("data-closing");
      dismissBasketDrawer();
    };
    const exit = panel.getAnimations?.().find(animation => (animation.effect as KeyframeEffect | null)?.target === panel);
    if (exit) void exit.finished.then(finish, finish);
    else finish();
  }, [dismissBasketDrawer]);

  useEffect(() => {
    const panel = dialog.current;
    if (!panel) return;
    if (!basketDrawer) {
      if (panel.open) panel.close();
      return;
    }
    if (panel.open && openedOn.current !== pathname) {
      closeDrawer();
    } else if (!panel.open) {
      openedOn.current = pathname;
      panel.showModal();
      closeButton.current?.focus();
    } else if (!panel.contains(document.activeElement)) {
      closeButton.current?.focus();
    }
  }, [basketDrawer, basket.lines, closeDrawer, pathname]);

  const lines = confirmation ? [confirmation.line] : basket.lines;
  const added = confirmation?.status === "success";
  const canViewBasket = !pendingAttempt;
  const viewBasketLabel = confirmation ? `View basket (${basket.count})` : "View basket";
  const money = (value: number) => formatMoney(value, basket.currency);
  const quantityButton = "grid min-h-9 min-w-9 place-items-center hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus aria-disabled:opacity-50";

  return (
    <dialog
      id="basket-drawer"
      ref={dialog}
      aria-labelledby="basket-drawer-heading"
      className={`${styles.drawer} fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-none w-full max-w-sm overflow-y-auto overscroll-contain border-l border-border bg-surface p-0 text-text shadow-card [scrollbar-gutter:stable]`}
      onCancel={event => {
        event.preventDefault();
        closeDrawer();
      }}
      onClick={event => {
        if (event.target === event.currentTarget) closeDrawer();
      }}
    >
      {basketDrawer && <div className="min-h-full px-4 sm:px-5">
        <header className="flex items-center justify-between gap-3 border-b border-border py-3">
          <h2 id="basket-drawer-heading" aria-live="polite" className="flex items-center gap-2 font-semibold">
            {confirmation && (
              <span aria-hidden="true" className="grid h-5 w-5 shrink-0 place-items-center">
                {added && <span className="grid h-full w-full place-items-center rounded-full border border-current text-xs text-success">✓</span>}
                {showLoading && <Spinner className="h-5 w-5 text-text-muted" />}
              </span>
            )}
            {added ? "Added to basket" : showLoading ? "Adding to basket…" : "Your basket"}
          </h2>
          <button ref={closeButton} type="button" className="grid h-11 w-11 cursor-pointer place-items-center rounded-md hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus" aria-label="Close basket drawer" onClick={closeDrawer}>
            <span aria-hidden="true" className="text-xl">×</span>
          </button>
        </header>

        {lines.length ? (
          <ul aria-label="Basket items" className="divide-y divide-border border-b border-border">
            {lines.map(line => (
              <li key={line.variantId} className="flex gap-3 py-5">
                {line.image && <Image src={line.image} alt="" width={72} height={80} className="h-20 w-[72px] shrink-0 rounded-lg border border-border bg-surface-muted object-contain" />}
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{line.title}</p>
                  {line.available && line.variantLabel !== "Standard" && <p className="text-sm text-text-muted">Size {line.variantLabel}</p>}
                  {confirmation && <p className="text-sm text-text-muted">Quantity in basket: {confirmation.status === "error" ? basket.lines.find(item => item.variantId === line.variantId)?.quantity ?? 0 : line.quantity}</p>}
                  {line.available ? (
                    <p className="mt-1 font-semibold">{money(confirmation ? line.unitPrice : line.total)}</p>
                  ) : (
                    <p className="mt-1 text-sm text-danger">Unavailable</p>
                  )}
                  {!confirmation && (
                    <div className="mt-2 flex items-center justify-between gap-2">
                      <div role="group" aria-label={`Quantity for ${line.title}, ${line.variantLabel}`} className="inline-flex items-center rounded-md border border-border">
                        <button type="button" className={quantityButton} aria-label={`Decrease quantity of ${line.title}, ${line.variantLabel}`} aria-disabled={pending || line.quantity <= 1 || !line.available} onClick={() => { if (!pending && line.quantity > 1 && line.available) setQty(line.variantId, line.quantity - 1); }}>−</button>
                        <span className="min-w-5 text-center text-sm tabular-nums" aria-live="polite">{line.quantity}</span>
                        <button type="button" className={quantityButton} aria-label={`Increase quantity of ${line.title}, ${line.variantLabel}`} aria-disabled={pending || line.quantity >= MAX_QUANTITY || !line.available} onClick={() => { if (!pending && line.quantity < MAX_QUANTITY && line.available) setQty(line.variantId, line.quantity + 1); }}>+</button>
                      </div>
                      <button type="button" className={`${quantityButton} rounded-md text-text-muted`} aria-label={`Remove ${line.title}, ${line.variantLabel} from basket`} aria-disabled={pending} onClick={() => { if (!pending) setQty(line.variantId, 0); }}>
                        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 10v7m4-7v7" /></svg>
                      </button>
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ul>
        ) : <p className="border-b border-border py-5">Your basket is empty.</p>}

        <div className="grid gap-3 py-5">
          {lines.length > 0 && <>
            {confirmation && <p className="flex justify-between text-sm"><span className="text-text-muted">Items in basket</span><strong>{basket.count}</strong></p>}
            <p className="flex justify-between font-semibold"><span>Subtotal</span><strong>{money(basket.subtotal)}</strong></p>
            <p className="text-sm text-text-muted">Delivery calculated at checkout.</p>
          </>}
          {confirmation?.status === "error" ? (
            <div className="grid gap-2">
              <StatusMessage role="alert">{confirmation.message}</StatusMessage>
              <Button variant="secondary" onClick={() => addToBasket(confirmation.attempt.product, confirmation.attempt.variantId)} disabled={pending}>Try again</Button>
            </div>
          ) : error && <StatusMessage role="alert">{error}</StatusMessage>}
          {lines.length > 0 && <CheckoutButton disabled={pending || Boolean(pendingAttempt) || confirmation?.status === "error" || !basket.canCheckout} label="Checkout" />}
          {canViewBasket ? (
            <Link href="/basket" onClick={closeDrawer} className={buttonStyles({ size: "lg", variant: "secondary" })}>{viewBasketLabel}</Link>
          ) : (
            <button type="button" disabled className={buttonStyles({ size: "lg", variant: "secondary" })}>{viewBasketLabel}</button>
          )}
          <Button variant="ghost" onClick={closeDrawer}>Continue shopping</Button>
        </div>

        {confirmation?.status === "success" && confirmation.recommendations.length > 0 && (
          <section aria-labelledby="basket-recommendations-title" className="border-t border-border py-5">
            <h3 id="basket-recommendations-title" className="font-semibold">You might also like</h3>
            <ul className="mt-3 divide-y divide-border">
              {confirmation.recommendations.map(product => {
                const variants = getVariants(product);
                return (
                  <li key={product.id} className="flex gap-3 py-3">
                    {product.image && <Image src={product.image} alt="" width={72} height={72} className="h-[72px] w-[72px] shrink-0 rounded-lg border border-border bg-surface-muted object-contain" />}
                    <div className="grid flex-1 gap-1">
                      <Link href={`/products/${product.id}`} onClick={closeDrawer} className="font-semibold hover:underline">{product.title}</Link>
                      <p className="text-sm">{money(Math.round(product.price * 100))}</p>
                      {variants.length > 1 ? (
                        <Link href={`/products/${product.id}`} onClick={closeDrawer} className={buttonStyles({ variant: "secondary", size: "sm" })}>Choose a size</Link>
                      ) : (
                        <AddToBasketButton variant="secondary" size="sm" onAdd={() => addToBasket(product, variants[0].id)} />
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </div>}
    </dialog>
  );
}
