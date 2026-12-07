"use client";

import { useActionState, useEffect, useState } from "react";
import Link from "next/link";
import { applyDiscount, placeOrder } from "../actions/checkout";
import { useShop } from "@/features/shop/providers/ShopProvider";
import { Button } from "@/components/ui/Button";
import { Select, TextInput } from "@/components/ui/FormControls";
import { StatusMessage } from "@/components/ui/Layout";
import type { CheckoutState, CustomerField } from "../utils/checkout";
import { trackEvent } from "@/lib/analytics";
import {
  basketContentsKey,
  DELIVERY_METHODS,
  isDeliveryMethod,
  summariseBasket,
  type BasketQuote,
} from "@/features/basket/utils/basket";
import { withDiscount, type DiscountResult } from "../utils/discount";
import { formatMoney } from "@/utils/money";
import OrderSummary from "@/features/orders/components/OrderSummary";
import { ChevronIcon } from "@/components/ui/ChevronIcon";

function DeliveryField({
  name,
  label,
  type = "text",
  autoComplete,
  minLength,
  maxLength,
  inputMode,
  pattern,
  help,
  state,
}: {
  name: CustomerField;
  label: string;
  type?: "text" | "email";
  autoComplete: string;
  minLength: number;
  maxLength: number;
  inputMode?: "email" | "text";
  pattern?: string;
  help?: string;
  state: CheckoutState;
}) {
  const error = state.fieldErrors?.[name];
  const descriptionId = `${name}-${error ? "error" : "help"}`;
  return (
    <div>
      <label htmlFor={name} className="mb-1.5 block font-medium">
        {label}{" "}
        <span aria-hidden="true" className="text-danger">
          *
        </span>
      </label>
      <TextInput
        id={name}
        name={name}
        type={type}
        autoComplete={autoComplete}
        inputMode={inputMode}
        required
        minLength={minLength}
        maxLength={maxLength}
        pattern={pattern}
        aria-invalid={Boolean(error)}
        aria-describedby={error || help ? descriptionId : undefined}
        className={
          error ? "border-danger focus:border-danger focus:ring-danger" : ""
        }
      />
      {error ? (
        <StatusMessage id={descriptionId} role="alert" className="mt-1 text-sm">
          {error}
        </StatusMessage>
      ) : help ? (
        <p id={descriptionId} className="mt-1 text-sm text-text-muted">
          {help}
        </p>
      ) : null}
    </div>
  );
}

function PaymentIcons() {
  return (
    <div
      role="img"
      className="flex flex-wrap items-center gap-2"
      aria-label="Example accepted payment methods: Visa, Mastercard, American Express, PayPal, and Apple Pay"
    >
      <span className="inline-flex h-9 min-w-14 items-center justify-center rounded-md border border-border bg-surface px-2 text-base font-black italic text-[#1434CB] shadow-sm">
        VISA
      </span>
      <span className="inline-flex h-9 min-w-14 items-center justify-center rounded-md border border-border bg-surface px-1 shadow-sm">
        <svg aria-hidden="true" viewBox="0 0 44 28" className="h-6 w-10">
          <circle cx="16" cy="14" r="10" fill="#EB001B" />
          <circle cx="28" cy="14" r="10" fill="#F79E1B" fillOpacity=".9" />
        </svg>
      </span>
      <span className="inline-flex h-9 min-w-14 items-center justify-center rounded-md border border-border bg-[#2E77BC] px-2 text-xs font-bold text-white shadow-sm">
        AMEX
      </span>
      <span className="inline-flex h-9 min-w-16 items-center justify-center rounded-md border border-border bg-surface px-2 text-sm font-bold italic shadow-sm">
        <span className="text-[#003087]">Pay</span>
        <span className="text-[#009CDE]">Pal</span>
      </span>
      <span className="inline-flex h-9 min-w-20 items-center justify-center rounded-md border border-border bg-surface px-2 text-sm font-semibold shadow-sm">
        Apple Pay
      </span>
    </div>
  );
}

export default function CheckoutForm({
  checkoutId,
  quote,
}: {
  checkoutId: string;
  quote: BasketQuote;
}) {
  const [deliveryMethod, setDeliveryMethod] = useState(quote.deliveryMethod);
  const [expanded, setExpanded] = useState(false);
  const [state, action, pending] = useActionState(
    async (previous: CheckoutState, form: FormData) => {
      const result = await placeOrder(previous, form);
      if (result.discountError) setExpanded(true);
      return result;
    },
    {},
  );
  const [code, setCode] = useState("");
  const [request, setRequest] = useState<{ code: string } | null>(null);
  const [validation, setValidation] = useState<{
    request: { code: string };
    basketKey: string;
    result: DiscountResult;
  } | null>(null);
  const { basket, pending: basketPending } = useShop();
  const basketKey = basketContentsKey(basket.lines);
  const basketChanged = basketKey !== basketContentsKey(quote.lines);
  const currentValidation =
    validation &&
    validation.request === request &&
    validation.basketKey === basketKey
      ? validation.result
      : null;
  const checking = Boolean(request && !currentValidation);
  const discount =
    currentValidation && "discount" in currentValidation
      ? currentValidation.discount
      : undefined;
  const discountError =
    currentValidation && "error" in currentValidation
      ? currentValidation.error
      : discount
        ? state.discountError
        : undefined;
  const preview = withDiscount(
    summariseBasket(basketChanged ? basket.lines : quote.lines, deliveryMethod),
    discount,
  );
  const deliveryNames = {
    standard: "Standard",
    premium: "Premium",
    "next-day": "Next day",
  };

  useEffect(() => {
    if (!request || currentValidation || basketPending) return;
    let active = true;
    void applyDiscount(checkoutId, request.code).then(
      (result) => {
        if (active) setValidation({ request, basketKey, result });
      },
      () => {
        if (active)
          setValidation({
            request,
            basketKey,
            result: {
              error: "We could not check your discount code. Please try again.",
            },
          });
      },
    );
    return () => {
      active = false;
    };
  }, [basketKey, basketPending, checkoutId, currentValidation, request]);

  function checkCode() {
    if (!checking && !basketPending) setRequest({ code });
  }

  return (
    <form
      action={action}
      onSubmit={(event) => {
        if (
          checking ||
          basketPending ||
          basketChanged ||
          (discountError && discount)
        ) {
          event.preventDefault();
          return;
        }
        const payment = new FormData(event.currentTarget).get("payment");
        trackEvent("order_submit", {
          payment_outcome: typeof payment === "string" ? payment : "unknown",
        });
      }}
      className="grid items-start gap-8 lg:grid-cols-5"
    >
      <input type="hidden" name="checkoutId" value={checkoutId} />
      {discount && (
        <input type="hidden" name="discountCode" value={discount.code} />
      )}
      <fieldset disabled={pending} className="contents">
        <section className="rounded-lg border border-border bg-surface p-4 sm:p-6 lg:col-span-3 lg:col-start-1 lg:row-start-1">
          <div className="mb-5 flex items-baseline justify-between gap-4">
            <h2 className="text-xl font-bold">Delivery details</h2>
            <p className="text-sm text-text-muted">
              <span className="text-danger">*</span> Required fields
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <DeliveryField
                name="name"
                label="Full name"
                autoComplete="name"
                minLength={2}
                maxLength={100}
                state={state}
              />
            </div>
            <div className="sm:col-span-2">
              <DeliveryField
                name="email"
                label="Email address"
                type="email"
                inputMode="email"
                autoComplete="email"
                minLength={3}
                maxLength={254}
                help="We’ll send the demo order confirmation here."
                state={state}
              />
            </div>
            <div className="sm:col-span-2">
              <DeliveryField
                name="address"
                label="Address"
                autoComplete="street-address"
                minLength={5}
                maxLength={200}
                state={state}
              />
            </div>
            <DeliveryField
              name="city"
              label="Town or city"
              autoComplete="address-level2"
              minLength={2}
              maxLength={100}
              state={state}
            />
            <DeliveryField
              name="postcode"
              label="UK postcode"
              autoComplete="postal-code"
              minLength={5}
              maxLength={12}
              pattern="[A-Za-z]{1,2}[0-9][A-Za-z0-9]? ?[0-9][A-Za-z]{2}"
              help="For example, SW1A 1AA."
              state={state}
            />
          </div>
          <label htmlFor="deliveryMethod" className="mt-5 block font-medium">
            Delivery method
          </label>
          <Select
            id="deliveryMethod"
            name="deliveryMethod"
            value={deliveryMethod}
            onChange={(event) => {
              const method = event.target.value;
              if (isDeliveryMethod(method)) {
                setDeliveryMethod(method);
                trackEvent("delivery_select", { method });
              }
            }}
            className="mt-1.5 w-full"
          >
            {DELIVERY_METHODS.map((method) => {
              const { delivery } = summariseBasket(preview.lines, method);
              return (
                <option key={method} value={method}>
                  {deliveryNames[method]} —{" "}
                  {delivery ? formatMoney(delivery, quote.currency) : "Free"}
                </option>
              );
            })}
          </Select>
        </section>
        <div className="grid gap-3 lg:sticky lg:top-32 lg:col-span-2 lg:col-start-4 lg:row-span-4 lg:row-start-1">
          <div className="rounded-lg border border-border bg-surface">
            <button
              type="button"
              aria-expanded={expanded}
              aria-controls="checkout-discount-panel"
              onClick={() => setExpanded((value) => !value)}
              className="flex w-full items-center justify-between gap-3 rounded-lg px-4 py-3 text-left text-sm font-semibold hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-focus"
            >
              <span className="flex items-center gap-2">
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="h-4 w-4"
                >
                  <path d="M20 14 14 20 4 10V4h6l10 10Z" />
                  <path d="M8 8h.01" />
                </svg>
                {discount
                  ? `Discount code ${discount.code}`
                  : "Have a discount code?"}
              </span>
              <ChevronIcon direction={expanded ? "up" : "down"} />
            </button>
            <div
              id="checkout-discount-panel"
              inert={!expanded}
              className={`grid transition-[grid-template-rows] duration-200 ease-out motion-reduce:transition-none ${expanded ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}
            >
              <div className="min-h-0 overflow-hidden">
                <div className="space-y-2 px-4 pb-4 pt-1">
                  <label htmlFor="discountCodeInput" className="sr-only">
                    Discount code
                  </label>
                  <div className="flex items-start gap-2">
                    <TextInput
                      id="discountCodeInput"
                      value={code}
                      onChange={(event) => {
                        setCode(event.target.value);
                        if (request && !discount) setRequest(null);
                      }}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") {
                          event.preventDefault();
                          if (!discount) checkCode();
                        }
                      }}
                      placeholder="e.g. 10OFF"
                      maxLength={32}
                      autoComplete="off"
                      readOnly={Boolean(discount)}
                      aria-invalid={Boolean(discountError)}
                      aria-describedby={
                        discountError ? "checkout-discount-error" : undefined
                      }
                      className="min-w-0 flex-1"
                    />
                    {discount ? (
                      <Button
                        variant="secondary"
                        onClick={() => {
                          setRequest(null);
                          setCode("");
                        }}
                      >
                        Remove
                      </Button>
                    ) : (
                      <Button
                        variant="secondary"
                        onClick={checkCode}
                        loading={checking}
                        loadingLabel="Checking discount code"
                        disabled={basketPending}
                      >
                        Apply
                      </Button>
                    )}
                  </div>
                  {discountError ? (
                    <StatusMessage
                      id="checkout-discount-error"
                      role="alert"
                      className="text-sm"
                    >
                      {discountError}
                    </StatusMessage>
                  ) : (
                    discount && (
                      <p
                        role="status"
                        className="text-sm font-medium text-success"
                      >
                        {discount.code} applied. You saved{" "}
                        {formatMoney(discount.amount, quote.currency)}.
                      </p>
                    )
                  )}
                </div>
              </div>
            </div>
          </div>
          <OrderSummary quote={preview} />
          {basketChanged && !basketPending && (
            <StatusMessage role="status" className="text-sm">
              Your basket has changed.{" "}
              <Link href="/basket" className="underline">
                Return to your basket
              </Link>{" "}
              to renew the stock reservation.
            </StatusMessage>
          )}
        </div>
        <section className="grid gap-5 rounded-lg border border-border bg-surface p-4 sm:p-6 lg:col-span-3 lg:col-start-1">
          <h2 className="text-xl font-bold">Demo payment</h2>
          <PaymentIcons />
          <p className="text-sm text-text-muted">
            This is a simulated payment. No money will be charged and no card
            details are required.
          </p>
          <label htmlFor="payment" className="font-medium">
            Simulated payment outcome
            <Select
              id="payment"
              name="payment"
              defaultValue="approve"
              className="mt-1.5 w-full"
            >
              <option value="approve">Payment approved</option>
              <option value="decline">Payment declined</option>
              <option value="pending">Leave payment pending</option>
            </Select>
          </label>
        </section>
        <Button
          type="submit"
          loading={pending}
          loadingLabel="Placing order"
          disabled={
            basketChanged ||
            basketPending ||
            checking ||
            Boolean(discountError && discount)
          }
          size="lg"
          className="lg:col-span-3 lg:col-start-1"
        >
          Place demo order
        </Button>
      </fieldset>
      {state.error && (
        <StatusMessage
          role="alert"
          className="rounded-md border border-danger bg-surface p-3 lg:col-span-3 lg:col-start-1"
        >
          {state.error}
        </StatusMessage>
      )}
    </form>
  );
}
