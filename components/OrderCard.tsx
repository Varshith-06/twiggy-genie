"use client";
import { useEffect, useState } from "react";
import { api, problem, rupees, type Order } from "./api";
import { Alert } from "./bits";

const STEPS = [["PLACED", "Placed"], ["ACCEPTED", "Accepted"], ["PREPARING", "Cooking"], ["OUT_FOR_DELIVERY", "On the way"], ["DELIVERED", "Delivered"]];
const HEADLINE: Record<string, string> = {
  PLACED: "Order placed", ACCEPTED: "The restaurant accepted it", PREPARING: "It's cooking",
  OUT_FOR_DELIVERY: "On its way to you", DELIVERED: "Delivered. Enjoy!", CANCELLED: "Order cancelled",
};

export function OrderCard({ id, initial }: { id: string; initial?: Order }) {
  const [order, setOrder] = useState<Order | undefined>(initial);
  const [error, setError] = useState("");

  useEffect(() => {
    const es = new EventSource(`/api/orders/${id}/stream`);
    es.onmessage = (e) => {
      const o = JSON.parse(e.data) as Order;
      setOrder(o);
      if (o.status === "DELIVERED" || o.status === "CANCELLED") es.close();
    };
    return () => es.close();
  }, [id]);

  if (!order) return <div className="rounded-3xl bg-paper p-4 text-cocoa">Finding your order…</div>;
  const at = STEPS.findIndex(([s]) => s === order.status);
  const cancelled = order.status === "CANCELLED";
  return (
    <section className="space-y-3 rounded-3xl border-[1.5px] border-crust bg-paper p-4" aria-label={`Order ${order.order_id}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <h3 className="text-xl font-bold" aria-live="polite">{HEADLINE[order.status]}</h3>
        <span className="text-sm text-cocoa">{order.order_id}</span>
      </div>
      {!cancelled && (
        <ol className="grid grid-cols-5 gap-1.5 text-center text-xs font-bold">
          {STEPS.map(([s, label], i) => (
            <li key={s} aria-current={i === at ? "step" : undefined} className={i <= at ? "text-leaf" : "text-cocoa"}>
              <span className={`mb-1 block h-2 rounded-full transition-colors duration-500 ${i <= at ? "bg-leaf" : "bg-crust"}`} />{label}
            </li>
          ))}
        </ol>
      )}
      <p className="text-sm">{order.items.map((i) => `${i.quantity} × ${i.name}`).join(", ")} from {order.restaurant}. <b>{rupees(order.total)}</b></p>
      <p className="text-sm text-cocoa">To {order.delivery_address}. Estimated {order.eta_minutes} minutes; this demo runs faster.</p>
      <Alert>{error}</Alert>
      {order.can_cancel && (
        <button className="text-sm font-bold text-chilli underline underline-offset-4" onClick={() => api<Order>(`/api/orders/${id}`, "DELETE").then(setOrder).catch((e) => setError(problem(e)))}>
          Cancel order
        </button>
      )}
    </section>
  );
}
