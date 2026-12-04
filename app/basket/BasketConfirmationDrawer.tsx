"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef } from "react";
import AddToBasketButton from "@/components/AddToBasketButton";
import { Button, buttonStyles } from "@/components/ui/Button";
import { StatusMessage } from "@/components/ui/Layout";
import { getVariants } from "@/lib/basket";
import { formatMoney } from "@/lib/money";
import { useShop } from "../ShopProvider";
import CheckoutButton from "./CheckoutButton";
import styles from "./BasketConfirmationDrawer.module.css";

export default function BasketConfirmationDrawer() {
  const { basket, basketConfirmation, dismissBasketConfirmation, addToBasket, pending, error } = useShop();
  const dialog = useRef<HTMLDialogElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const pathname = usePathname();
  const openedOn = useRef(pathname);

  const closeDrawer = useCallback(() => {
    const panel = dialog.current;
    if (!panel?.open || panel.hasAttribute("data-closing")) return;
    panel.setAttribute("data-closing", "");
    const finish = () => {
      panel.close();
      panel.removeAttribute("data-closing");
      dismissBasketConfirmation();
    };
    const exit = panel.getAnimations?.().find(animation => (animation.effect as KeyframeEffect | null)?.target === panel);
    if (exit) void exit.finished.then(finish, finish);
    else finish();
  }, [dismissBasketConfirmation]);

  useEffect(() => {
    const panel = dialog.current;
    if (!panel) return;
    if (!basketConfirmation) {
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
  }, [basketConfirmation, closeDrawer, pathname]);

  const money = (value: number) => formatMoney(value, basket.currency);

  return (
    <dialog
      ref={dialog}
      aria-labelledby="basket-confirmation-heading"
      className={`${styles.drawer} fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-none w-full max-w-sm overflow-y-auto overscroll-contain border-l border-border bg-surface p-0 text-text shadow-card`}
      onCancel={event => {
        event.preventDefault();
        closeDrawer();
      }}
      onClick={event => {
        if (event.target === event.currentTarget) closeDrawer();
      }}
    >
      {basketConfirmation && <div className="min-h-full px-4 sm:px-5">
        <header className="flex items-center justify-between gap-3 border-b border-border py-3">
          <h2 id="basket-confirmation-heading" className="flex items-center gap-2 font-semibold">
            <span aria-hidden="true" className="grid h-5 w-5 place-items-center rounded-full border border-current text-xs text-success">✓</span>
            Added to basket
          </h2>
          <button ref={closeButton} type="button" className="grid h-11 w-11 cursor-pointer place-items-center rounded-md hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus" aria-label="Close basket confirmation" onClick={closeDrawer}>
            <span aria-hidden="true" className="text-xl">×</span>
          </button>
        </header>

        <div className="flex gap-3 border-b border-border py-5">
          {basketConfirmation.line.image && (
            <Image src={basketConfirmation.line.image} alt="" width={72} height={80} className="h-20 w-[72px] shrink-0 rounded-lg border border-border bg-surface-muted object-contain" />
          )}
          <div>
            <p className="font-semibold">{basketConfirmation.line.title}</p>
            {basketConfirmation.line.variantLabel !== "Standard" && <p className="text-sm text-text-muted">Size {basketConfirmation.line.variantLabel}</p>}
            <p className="text-sm text-text-muted">Quantity in basket: {basketConfirmation.line.quantity}</p>
            <p className="mt-1 font-semibold">{money(basketConfirmation.line.unitPrice)}</p>
          </div>
        </div>

        <div className="grid gap-3 py-5">
          <p className="flex justify-between text-sm"><span className="text-text-muted">Items in basket</span><strong>{basket.count}</strong></p>
          <p className="flex justify-between text-sm"><span className="text-text-muted">Basket subtotal</span><strong>{money(basket.subtotal)}</strong></p>
          {error && <StatusMessage role="alert">{error}</StatusMessage>}
          <Link href="/basket" onClick={closeDrawer} className={buttonStyles({ size: "lg" })}>View basket ({basket.count})</Link>
          <CheckoutButton disabled={pending || !basket.canCheckout} variant="secondary" />
          <Button variant="ghost" onClick={closeDrawer}>Continue shopping</Button>
        </div>

        {basketConfirmation.recommendations.length > 0 && (
          <section aria-labelledby="basket-recommendations-title" className="border-t border-border py-5">
            <h3 id="basket-recommendations-title" className="font-semibold">You might also like</h3>
            <ul className="mt-3 divide-y divide-border">
              {basketConfirmation.recommendations.map(product => {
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
