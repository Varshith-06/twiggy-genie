export const STATUSES = ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"] as const;
export type OrderStatus = (typeof STATUSES)[number] | "CANCELLED";

const STARTS_AT = [0, 0.07, 0.3, 0.6, 1];

export const simSeconds = () => Number(process.env.SIM_SECONDS) || 300;

export function timeline(placedAt: Date, cancelledAt: Date | null, now = new Date()) {
  const total = simSeconds() * 1000;
  const end = cancelledAt ?? now;
  const events: { status: OrderStatus; at: string }[] = STATUSES.map((status, i) => ({
    status: status as OrderStatus,
    at: new Date(placedAt.getTime() + STARTS_AT[i] * total),
  }))
    .filter((e, i) => i === 0 || e.at <= end)
    .map((e) => ({ status: e.status, at: e.at.toISOString() }));
  if (cancelledAt) events.push({ status: "CANCELLED", at: cancelledAt.toISOString() });
  return events;
}

export function statusAt(placedAt: Date, cancelledAt: Date | null, now = new Date()): OrderStatus {
  return timeline(placedAt, cancelledAt, now).at(-1)!.status;
}

export const canCancel = (s: OrderStatus) => s === "PLACED" || s === "ACCEPTED";
