"use client";
import { useEffect, useRef, useState } from "react";
import { api, ApiError, problem, rupees, type Cart, type Order, type Preview } from "./api";
import { Alert, VegMark } from "./bits";

export function CartPanel({ cart, setCart, onOrdered }: { cart: Cart | null; setCart: (c: Cart) => void; onOrdered: (o: Order) => void }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [second, setSecond] = useState(false);
  const [share, setShare] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (!share) return;
    const t = setInterval(() => api<Cart>("/api/cart").then(setCart).catch(() => {}), 4000);
    return () => clearInterval(t);
  }, [share, setCart]);

  async function act(fn: () => Promise<void>) {
    setBusy(true);
    setError("");
    try { await fn(); } catch (e) { setError(problem(e)); } finally { setBusy(false); }
  }
  const setQty = (dish_id: string, quantity: number) => act(async () => setCart(await api<Cart>("/api/cart", "POST", { dish_id, quantity, mode: "set" })));
  const review = () => act(async () => {
    setPreview(await api<Preview>("/api/orders/preview", "POST"));
    setSecond(false);
    dialog.current?.showModal();
  });
  const place = () => act(async () => {
    try {
      const o = await api<Order>("/api/orders", "POST", { confirmation_id: preview!.confirmation_id });
      dialog.current?.close();
      setShare(null);
      onOrdered(o);
    } catch (e) {
      if (!(e instanceof ApiError) || e.code !== "SECOND_CONFIRMATION_REQUIRED") throw e;
      setPreview({ ...preview!, confirmation_id: e.data.confirmation_id });
      setSecond(true);
    }
  });
  const toggleShare = (on: boolean) => act(async () => {
    const { share_code } = await api<{ share_code: string | null }>("/api/cart/share", "POST", { on });
    setShare(share_code && `${location.origin}/g/${share_code}`);
    setCopied(false);
  });

  if (!cart) return <p className="p-6 text-cocoa">Fetching your cart…</p>;
  if (!cart.items.length)
    return (
      <div className="p-6">
        <h2 className="text-2xl font-bold">Your cart</h2>
        <p className="mt-2 text-cocoa">Nothing here yet. Tell Genie what you feel like eating.</p>
      </div>
    );

  return (
    <div className="space-y-4 p-5 sm:p-6">
      <div>
        <h2 className="text-2xl font-bold">Your cart</h2>
        <p className="text-cocoa">From {cart.restaurant?.name}, about {cart.eta_minutes} min</p>
      </div>
      <ul className="divide-y-[1.5px] divide-dashed divide-crust">
        {cart.items.map((i) => (
          <li key={i.dish_id + i.added_by} className="flex items-center gap-3 py-3">
            <VegMark type={i.veg_type} />
            <div className="min-w-0 flex-1">
              <p className="font-bold leading-tight">{i.name}</p>
              <p className="text-sm text-cocoa">{rupees(i.line_total)}{i.added_by && `, added by ${i.added_by}`}</p>
            </div>
            <div className="flex items-center rounded-full border-[1.5px] border-crust bg-white">
              <button aria-label={`One less ${i.name}`} disabled={busy} className="size-9 text-lg font-bold" onClick={() => setQty(i.dish_id, i.quantity - 1)}>−</button>
              <span className="min-w-5 text-center font-bold tabular-nums">{i.quantity}</span>
              <button aria-label={`One more ${i.name}`} disabled={busy} className="size-9 text-lg font-bold" onClick={() => setQty(i.dish_id, i.quantity + 1)}>+</button>
            </div>
          </li>
        ))}
      </ul>
      <div className="flex items-baseline justify-between font-display text-2xl font-bold"><span>Total</span><span className="tabular-nums">{rupees(cart.total)}</span></div>
      {cart.over_budget && <p className="text-sm text-cocoa">That's {rupees(cart.total - cart.budget)} over your usual {rupees(cart.budget)}.</p>}
      {!preview && <Alert>{error}</Alert>}
      <button className="btn w-full" disabled={busy} onClick={review}>Review order</button>

      {share ? (
        <div className="space-y-2 rounded-2xl bg-cream p-3 text-sm">
          <p className="font-bold">Friends can add dishes with this link</p>
          <input readOnly value={share} aria-label="Group order link" className="field" onFocus={(e) => e.target.select()} />
          <div className="flex gap-4 font-bold text-tandoor">
            <button className="underline underline-offset-4" onClick={() => navigator.clipboard.writeText(share).then(() => setCopied(true), () => {})}>{copied ? "Link copied" : "Copy link"}</button>
            <button className="underline underline-offset-4" onClick={() => toggleShare(false)}>Stop sharing</button>
          </div>
        </div>
      ) : (
        <button className="btn-soft w-full" disabled={busy} onClick={() => toggleShare(true)}>Order with friends</button>
      )}

      <dialog ref={dialog} onClose={() => { setPreview(null); setError(""); }} className="m-auto w-[min(26rem,calc(100vw-2rem))] rounded-[2rem] bg-paper p-6 text-ink backdrop:bg-ink/50">
        {preview && (
          <div className="space-y-4">
            <h2 className="text-2xl font-bold">{second ? `${rupees(preview.total)}. Are you sure?` : "Order this?"}</h2>
            {second ? (
              <p>It's a big order, so we check twice.</p>
            ) : (
              <>
                <ul className="space-y-1">{preview.items.map((i) => <li key={i.dish_id + i.added_by} className="flex justify-between gap-4"><span>{i.quantity} × {i.name}</span><span className="tabular-nums">{rupees(i.line_total)}</span></li>)}</ul>
                <p className="flex justify-between border-t-[1.5px] border-dashed border-crust pt-3 font-bold"><span>Total</span><span>{rupees(preview.total)}</span></p>
                <p className="text-sm text-cocoa">To {preview.delivery_address}, in about {preview.eta_minutes} minutes.</p>
                {preview.warnings.map((w) => <p key={w} className="text-sm font-semibold">{w}</p>)}
              </>
            )}
            <Alert>{error}</Alert>
            <div className="flex gap-3">
              <button className="btn-soft flex-1" onClick={() => dialog.current?.close()}>Not yet</button>
              <button className="btn flex-1" disabled={busy} onClick={place}>{second ? "Yes, order it" : "Place order"}</button>
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
}
