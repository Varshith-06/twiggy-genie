"use client";
import { useEffect, useState } from "react";
import { api, ApiError, problem, rupees } from "./api";
import { Alert, Handi, Spice, VegMark } from "./bits";

type Group = {
  host: string; restaurant: string; total: number; items: { name: string; quantity: number; added_by: string }[];
  menu: { id: string; name: string; price: number; veg_type: string; spice_level: number }[];
};

export function GroupPage({ code }: { code: string }) {
  const [g, setG] = useState<Group | null>(null);
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [closed, setClosed] = useState(false);
  const url = `/api/group/${encodeURIComponent(code)}`;

  useEffect(() => {
    if (closed) return;
    const load = () => api<Group>(url).then(setG).catch((e) => { if (e instanceof ApiError && e.code === "GROUP_NOT_FOUND") setClosed(true); });
    void load();
    const t = setInterval(load, 4000);
    return () => clearInterval(t);
  }, [url, closed]);

  if (closed) return <main className="mx-auto max-w-xl px-5 py-16"><Handi size={64} /><h1 className="mt-4 text-4xl font-extrabold">This group order has closed</h1><p className="mt-3">Ask your friend for a new link.</p></main>;
  if (!g) return <main className="grid min-h-dvh place-items-center"><Handi size={72} busy /></main>;
  return (
    <main className="mx-auto max-w-3xl space-y-5 px-4 py-8">
      <h1 className="text-4xl font-extrabold">{g.host} is ordering from {g.restaurant}</h1>
      <label className="block max-w-xs font-bold">Your name<input value={name} onChange={(e) => setName(e.target.value)} maxLength={24} className="field mt-1 font-normal" /></label>
      <Alert>{error}</Alert>
      <section className="rounded-3xl bg-paper p-5" aria-live="polite">
        <h2 className="text-2xl font-bold">In the cart: {rupees(g.total)}</h2>
        <ul className="mt-2">{g.items.map((i, n) => <li key={n}>{i.quantity} × {i.name} <span className="text-cocoa">for {i.added_by}</span></li>)}</ul>
        <p className="mt-2 text-sm text-cocoa">{g.host} reviews and places the order.</p>
      </section>
      <ul className="grid gap-2 sm:grid-cols-2">
        {g.menu.map((d) => (
          <li key={d.id} className="flex items-center gap-3 rounded-2xl bg-paper p-3">
            <div className="flex-1"><p className="flex items-center gap-1.5 font-bold"><VegMark type={d.veg_type} />{d.name}</p><p className="text-sm text-cocoa">{rupees(d.price)} <Spice level={d.spice_level} /></p></div>
            <button className="btn-soft" aria-label={`Add ${d.name}`} onClick={() => {
              if (!name.trim()) return setError("Add your name first, so everyone knows whose dish it is.");
              api<Group>(url, "POST", { name, dish_id: d.id }).then((x) => { setG(x); setError(""); }).catch((e) => setError(problem(e)));
            }}>Add</button>
          </li>
        ))}
      </ul>
    </main>
  );
}
