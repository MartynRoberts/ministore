"use server";

import { basketContentsKey, isDeliveryMethod, quoteBasket, summariseBasket } from "@/features/basket/utils/basket";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getCurrentSessionId, getShopSession } from "@/features/shop/actions/shop";
import { getShopStore } from "@/lib/database/shop-store";
import { getCheckoutProducts } from "../api/checkout-api";
import { CheckoutValidationError, createCheckoutDraft, fingerprint, parseCustomer, validateCheckout, type CheckoutState } from "../utils/checkout";
import { validateDiscount, withDiscount, type DiscountResult } from "../utils/discount";

class DiscountValidationError extends Error {}

export async function applyDiscount(checkoutId: string, code: string): Promise<DiscountResult> {
  const sessionId = await getCurrentSessionId();
  const draft = sessionId ? await getShopStore().getCheckout(sessionId, checkoutId) : null;
  if (!draft || draft.expiresAt <= Date.now()) return { error: "Your checkout has expired. Return to your basket to start again." };
  const { basket } = await getShopSession();
  const quote = basketContentsKey(basket.lines) === basketContentsKey(draft.quote.lines) ? draft.quote : basket;
  return validateDiscount(code, quote);
}

export async function placeOrder(_previous: CheckoutState, form: FormData): Promise<CheckoutState> {
  const sessionId = await getCurrentSessionId();
  if (!sessionId) return { error: "Your session has expired. Please return to your basket." };
  const checkoutId = form.get("checkoutId");
  if (typeof checkoutId !== "string" || checkoutId.length > 100) return { error: "Invalid checkout. Please reload this page." };
  const store = getShopStore();
  const existing = await store.orderForCheckout(sessionId, checkoutId);
  if (existing) redirect(`/orders/${existing.id}`);
  const draft = await store.getCheckout(sessionId, checkoutId);
  if (!draft || draft.expiresAt < Date.now()) return { error: "This checkout has expired. Return to your basket to reserve the items again." };
  const deliveryMethod = form.get("deliveryMethod") ?? draft.quote.deliveryMethod;
  if (!isDeliveryMethod(deliveryMethod)) return { error: "Choose a valid delivery option." };
  let customer;
  try { customer = parseCustomer(form); } catch (error) {
    if (error instanceof CheckoutValidationError) return { error: error.message, fieldErrors: error.fieldErrors };
    return { error: error instanceof Error ? error.message : "Check your delivery details." };
  }
  const payment = form.get("payment");
  if (payment !== "approve" && payment !== "decline" && payment !== "pending") return { error: "Choose a simulated payment outcome." };
  let products;
  try { products = await store.localProducts(await getCheckoutProducts(), checkoutId); } catch {
    await store.releaseCheckout(sessionId, checkoutId);
    return { error: "We cannot verify current prices and stock. Please try again shortly." };
  }
  let order;
  try {
    order = await store.placeOrder(sessionId, checkoutId, shop => {
      if (draft.expiresAt < Date.now()) throw new Error("This checkout has expired. Please reload this page.");
      const verifiedQuote = validateCheckout(shop, products);
      if (fingerprint(verifiedQuote) !== draft.fingerprint) throw new Error("Your basket or its prices have changed. Reload checkout to review the updated total.");
      const discountCode = form.get("discountCode");
      let quote = summariseBasket(verifiedQuote.lines, deliveryMethod);
      if (discountCode !== null && discountCode !== "") {
        const result = validateDiscount(discountCode, quote);
        if ("error" in result) throw new DiscountValidationError(result.error);
        quote = withDiscount(quote, result.discount);
      }
      if (payment === "decline") throw new Error("Simulated payment declined. Your basket is unchanged. Return to your basket to try again.");
      return { id: randomUUID(), createdAt: new Date().toISOString(), customer, quote, paymentStatus: payment === "pending" ? "simulated-pending" as const : "simulated-paid" as const };
    });
  } catch (error) {
    if (error instanceof DiscountValidationError) return { discountError: error.message };
    await store.releaseCheckout(sessionId, checkoutId);
    return { error: error instanceof Error ? error.message : "We could not place your order. Please try again." };
  }
  revalidatePath("/", "layout");
  redirect(`/orders/${order.id}`);
}

export async function beginCheckout(): Promise<CheckoutState> {
  const sessionId = await getCurrentSessionId();
  if (!sessionId) return { error: "Your basket is empty." };
  const store = getShopStore();
  let products;
  try { products = await getCheckoutProducts(); } catch {
    return { error: "We cannot verify current prices. Please try again shortly." };
  }
  let id;
  try {
    await store.seedInventory(products);
    const quote = quoteBasket(await store.read(sessionId), products);
    if (!quote.canCheckout) return { error: "Your basket is empty or contains unavailable items." };
    const draft = createCheckoutDraft(quote);
    await store.createCheckout(sessionId, draft);
    id = draft.id;
  } catch (error) { return { error: error instanceof Error ? error.message : "Unable to reserve stock." }; }
  redirect(`/checkout?id=${id}`);
}
