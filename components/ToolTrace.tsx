"use client";
import { rupees } from "./api";

export type ToolPart = { type: "dynamic-tool"; toolCallId: string; toolName: string; state: string; input?: any; output?: any; errorText?: string };

function describe(p: ToolPart): string {
  const i = p.input ?? {}, o = p.output;
  if (!o) return { search_restaurants: "Searching", get_menu: "Reading a menu", add_to_cart: "Updating your cart", view_cart: "Checking your cart", preview_order: "Preparing the preview", place_order: "Placing the order", track_order: "Checking the order", cancel_order: "Cancelling the order" }[p.toolName] ?? p.toolName;
  if (o.error) return o.error === "AWAITING_USER" ? "Waiting for your yes" : o.error === "SECOND_CONFIRMATION_REQUIRED" ? "Big order, checking twice" : `Not done: ${o.message ?? o.error}`;
  switch (p.toolName) {
    case "search_restaurants": {
      const bits = [i.query ?? i.cuisine ?? "food", i.veg_only && "veg", i.min_spice && "spicy", `up to ${rupees(o.applied_filters.max_price)}`, i.max_eta_minutes && `within ${i.max_eta_minutes} min`].filter(Boolean);
      const hid = o.hidden_for_safety.count;
      return `Searched ${bits.join(", ")}: ${o.results.length} restaurant${o.results.length === 1 ? "" : "s"}${hid ? `, ${hid} dishes hidden for your diet or allergies` : ""}`;
    }
    case "get_menu": return `Read the menu at ${o.restaurant.name}`;
    case "add_to_cart": return `${i.quantity === 0 ? "Removed a dish" : "Updated the cart"}: now ${rupees(o.total)}`;
    case "view_cart": return "Checked your cart";
    case "preview_order": return `Previewed the order: ${rupees(o.total)}`;
    case "place_order": return `Placed order ${o.order_id}`;
    case "track_order": return `Checked order ${o.order_id}`;
    case "cancel_order": return `Cancelled order ${o.order_id}`;
    default: return p.toolName;
  }
}

export function ToolTrace({ parts }: { parts: ToolPart[] }) {
  return (
    <ul className="space-y-1 border-l-[3px] border-dotted border-saffron pl-3 text-sm text-cocoa">
      {parts.map((p) => (
        <li key={p.toolCallId}>
          <details>
            <summary className={`marker:text-crust ${p.output?.error ? "text-chilli" : ""}`}>{describe(p)}{!p.output && !p.errorText && "…"}</summary>
            <pre className="mt-1 max-h-56 overflow-auto rounded-xl bg-paper p-3 text-xs whitespace-pre-wrap break-words">{`${p.toolName}(${JSON.stringify(p.input ?? {})})\n\n${JSON.stringify(p.output ?? p.errorText ?? "waiting", null, 1)}`}</pre>
          </details>
        </li>
      ))}
    </ul>
  );
}
