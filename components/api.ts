export type CartItem = { dish_id: string; name: string; price: number; quantity: number; line_total: number; spice_level: number; veg_type: string; added_by: string };
export type Cart = { restaurant: { id: string; name: string } | null; items: CartItem[]; total: number; eta_minutes: number | null; budget: number; over_budget: boolean };
export type Preview = Cart & { confirmation_id: string; expires_at: string; delivery_address: string; needs_second_confirmation: boolean; warnings: string[] };
export type Order = {
  order_id: string; status: string; restaurant: string; items: { name: string; quantity: number; price: number }[];
  total: number; delivery_address: string; eta_minutes: number; placed_at: string; can_cancel: boolean; history: { status: string; at: string }[];
};

export class ApiError extends Error {
  constructor(public code: string, message: string, public data: Record<string, any>) { super(message); }
}

export async function api<T>(url: string, method = "GET", json?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { method, headers: json === undefined ? undefined : { "Content-Type": "application/json" }, body: json === undefined ? undefined : JSON.stringify(json) });
  } catch {
    throw new ApiError("OFFLINE", "Can't reach Twiggy. Check your connection and try again.", {});
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.error ?? "ERROR", data.message ?? "Something went wrong. Please try again.", data);
  return data as T;
}

export const rupees = (n: number) => `₹${n.toLocaleString("en-IN")}`;
export const problem = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong. Please try again.");
