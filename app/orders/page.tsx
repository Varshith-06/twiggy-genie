import Link from "next/link";
import { redirect } from "next/navigation";
import { Header } from "@/components/Header";
import { OrderCard } from "@/components/OrderCard";
import { listOrders } from "@/lib/commerce";
import { currentUser } from "@/lib/session";

export default async function Orders() {
  const user = await currentUser();
  if (!user) redirect("/");
  const orders = await listOrders(user);
  const active = (s: string) => s !== "DELIVERED" && s !== "CANCELLED";
  return (
    <>
      <Header />
      <main className="mx-auto max-w-2xl space-y-4 px-4 py-6">
        <h1 className="text-4xl font-extrabold">Your orders</h1>
        {!orders.length && <p>Nothing yet. <Link href="/" className="font-bold text-tandoor underline underline-offset-4">Ask Genie for something good.</Link></p>}
        {orders.map((o) => active(o.status) ? <OrderCard key={o.order_id} id={o.order_id} initial={o} /> : (
          <section key={o.order_id} className="rounded-3xl bg-paper p-4">
            <div className="flex justify-between gap-4 font-bold"><span>{o.restaurant}</span><span>₹{o.total.toLocaleString("en-IN")}</span></div>
            <p className="text-sm">{o.items.map((i) => `${i.quantity} × ${i.name}`).join(", ")}</p>
            <p className="text-sm text-cocoa">{o.status === "DELIVERED" ? "Delivered" : "Cancelled"}, ordered {new Date(o.placed_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" })}</p>
          </section>
        ))}
      </main>
    </>
  );
}
