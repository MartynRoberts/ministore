"use server";
import { revalidatePath } from "next/cache";
import { isAdmin } from "@/features/admin/lib/admin-auth";
import { getShopStore } from "@/lib/database/shop-store";
import { getCurrentSessionId } from "@/features/shop/actions/shop";
import { orderTransitions, type OrderStatus } from "../utils/order-status";

type Result = { error?: string; success?: string };
function status(value: FormDataEntryValue | null): OrderStatus {
  if (typeof value !== "string" || !Object.hasOwn(orderTransitions, value)) throw new Error("Invalid order status.");
  return value as OrderStatus;
}
async function changeOrder(form: FormData, sessionId?: string): Promise<Result> {
  try {
    const id = form.get("id");
    if (typeof id !== "string" || id.length > 100) throw new Error("Invalid order.");
    const target = sessionId === undefined ? status(form.get("status")) : "cancelled";
    await getShopStore().transitionOrder(id, target, status(form.get("expected")), sessionId);
    revalidatePath("/", "layout");
    return { success: "Order updated." };
  } catch (error) { return { error: error instanceof Error ? error.message : "Unable to update order." }; }
}
export async function updateOrder(_previous: Result, form: FormData): Promise<Result> {
  if (!await isAdmin()) return { error: "Administrator sign-in required." };
  return changeOrder(form);
}
export async function cancelOrder(_previous: Result, form: FormData): Promise<Result> {
  const sessionId = await getCurrentSessionId();
  if (!sessionId) return { error: "Please return to your order history." };
  return changeOrder(form, sessionId);
}
