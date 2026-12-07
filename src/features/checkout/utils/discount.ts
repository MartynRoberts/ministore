import type { BasketDiscount, BasketQuote } from "@/features/basket/utils/basket";
import { formatMoney } from "@/utils/money";

type DiscountRule = { percentage: number; expiresAt?: number; minimumSpend?: number };
const discountCodes: ReadonlyMap<string, DiscountRule> = new Map([
  ["10OFF", { percentage: 10 }],
]);

export type DiscountResult = { discount: BasketDiscount } | { error: string };

export function validateDiscount(
  input: unknown,
  quote: BasketQuote,
  rules = discountCodes,
  now = Date.now(),
): DiscountResult {
  const code = typeof input === "string" ? input.trim().toUpperCase() : "";
  if (!code) return { error: "Enter a discount code." };
  const rule = rules.get(code);
  if (!rule) return { error: "This discount code is invalid." };
  if (rule.expiresAt !== undefined && rule.expiresAt <= now) return { error: "This discount code has expired." };
  const remaining = (rule.minimumSpend ?? 0) - quote.subtotal;
  if (remaining > 0) return { error: `Spend ${formatMoney(remaining, quote.currency)} more to use this discount code.` };
  if (!quote.canCheckout) return { error: "Your basket needs at least one item and no unavailable items to use this discount code." };
  return { discount: { code, amount: Math.round(quote.subtotal * rule.percentage / 100) } };
}

export function withDiscount(quote: BasketQuote, discount?: BasketDiscount): BasketQuote {
  return discount ? { ...quote, discount, total: quote.total - discount.amount } : quote;
}
