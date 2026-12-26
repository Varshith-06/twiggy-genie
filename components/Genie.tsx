"use client";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, problem, rupees, type Cart, type Order } from "./api";
import { Alert, Handi, Spice, VegMark } from "./bits";
import { CartPanel } from "./CartPanel";
import { Header } from "./Header";
import { OrderCard } from "./OrderCard";
import { ToolTrace, type ToolPart } from "./ToolTrace";
import { useVoice } from "./voice";

type Person = { id: string; name: string; city: string; diet: string; allergens: string[] };
type FoundDish = { id: string; name: string; price: number; veg_type: string; spice_level: number; eta_minutes: number; from: string };

const toolParts = (m: UIMessage) => m.parts.filter((p) => p.type === "dynamic-tool") as unknown as ToolPart[];
const textOf = (m: UIMessage) => m.parts.map((p) => (p.type === "text" ? p.text : "")).join(" ").trim();
const rich = (t: string) => t.split(/\*\*(.+?)\*\*/g).map((s, i) => (i % 2 ? <b key={i}>{s}</b> : s));

export function Genie({ user }: { user: Person }) {
  const [cart, setCart] = useState<Cart | null>(null);
  const [ideas, setIdeas] = useState<string[]>([]);
  const [slot, setSlot] = useState("");
  const [input, setInput] = useState("");
  const [speakReplies, setSpeakReplies] = useState(false);
  const [lang, setLang] = useState("en-IN");
  const [notice, setNotice] = useState("");
  const [cartOpen, setCartOpen] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const store = `genie:${user.id}`;

  const refreshCart = useCallback(() => api<Cart>("/api/cart").then(setCart).catch((e) => setNotice(problem(e))), []);
  const speakRef = useRef<(t: string) => void>(() => {});
  const { messages, sendMessage, setMessages, status, stop, error, regenerate } = useChat({
    transport: new DefaultChatTransport({ api: "/api/chat" }),
    throttle: 50,
    onFinish: ({ message, isAbort, isError }) => {
      void refreshCart();
      if (!isAbort && !isError) speakRef.current(textOf(message));
    },
  });
  const busy = status === "submitted" || status === "streaming";

  const send = useCallback((text: string) => {
    if (!text.trim()) return;
    setNotice("");
    setInput("");
    void sendMessage({ text: text.trim().slice(0, 1000) });
  }, [sendMessage]);

  const voice = useVoice((t) => { setSpeakReplies(true); send(t); });
  speakRef.current = speakReplies ? voice.speak : () => {};

  useEffect(() => {
    try { const saved = JSON.parse(localStorage.getItem(store) ?? "[]"); if (saved.length) setMessages(saved); } catch {}
    void refreshCart();
    api<{ slot: string; ideas: string[] }>("/api/suggestions").then((s) => { setIdeas(s.ideas); setSlot(s.slot); }).catch(() => {});
  }, [store, setMessages, refreshCart]);

  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
    if (status === "ready" && messages.length) try { localStorage.setItem(store, JSON.stringify(messages.slice(-30))); } catch {}
  }, [messages, status, store]);

  const toolsDone = messages.at(-1)?.role === "assistant" ? toolParts(messages.at(-1)!).filter((p) => p.output).length : 0;
  useEffect(() => { if (toolsDone) void refreshCart(); }, [toolsDone, refreshCart]);

  const onOrdered = (o: Order) => {
    void refreshCart();
    setCartOpen(false);
    setMessages((m) => [...m, { id: o.order_id, role: "assistant", parts: [{ type: "text", text: "Done! Your order is in." }, { type: "data-order", data: o }] } as UIMessage]);
  };
  const addDish = (d: FoundDish) =>
    api<Cart>("/api/cart", "POST", { dish_id: d.id }).then((c) => { setCart(c); setNotice(""); }).catch((e) => setNotice(problem(e)));

  return (
    <div className="flex h-dvh flex-col">
      <Header>
        <button className="rounded-full bg-saffron px-3.5 py-1 lg:hidden" aria-expanded={cartOpen} onClick={() => setCartOpen(!cartOpen)}>
          {cartOpen ? "Back to chat" : `Cart ${rupees(cart?.total ?? 0)}`}
        </button>
      </Header>
      <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[minmax(0,1fr)_24rem] lg:gap-6 lg:px-6 lg:pb-6">
        <main className={`min-h-0 min-w-0 flex-col ${cartOpen ? "hidden lg:flex" : "flex"}`}>
          <div className="min-h-0 flex-1 overflow-y-auto px-4 sm:px-2" role="log" aria-label="Chat with Genie">
            <div className="mx-auto max-w-2xl space-y-5 py-4">
              {messages.length === 0 && (
                <div className="pt-[8vh]">
                  <Handi size={76} />
                  <h1 className="mt-4 text-4xl font-extrabold sm:text-5xl">Hi {user.name.split(" ")[0]}, what are you craving?</h1>
                  <p className="mt-3 text-cocoa">
                    Ordering {user.diet === "nonveg" ? "" : `${user.diet} `}food in {user.city}{slot && `, right on ${slot} time`}.
                    {user.allergens.length > 0 && ` Keeping you safe from ${user.allergens.map((a) => a.replace("_", " ")).join(", ")}.`}
                  </p>
                  <div className="mt-6 flex flex-wrap gap-2.5">{ideas.map((i) => <button key={i} className="btn-soft" onClick={() => send(i)}>{i}</button>)}</div>
                </div>
              )}
              {messages.map((m, i) => <Bubble key={m.id} m={m} last={i === messages.length - 1} busy={busy} send={send} addDish={addDish} />)}
              {status === "submitted" && <div className="flex items-center gap-2 text-cocoa"><Handi busy />Thinking…</div>}
              {error && (
                <div className="flex flex-wrap items-center gap-3">
                  <Alert>{readError(error)}</Alert>
                  <button className="btn-soft" onClick={() => regenerate()}>Try again</button>
                </div>
              )}
              <div ref={end} />
            </div>
          </div>

          <div className="mx-auto w-full max-w-2xl space-y-2 px-4 pt-2 pb-4 sm:px-2 lg:pb-0">
            <Alert>{notice || voice.error}</Alert>
            <form className="flex items-center gap-2 rounded-[2rem] border-[1.5px] border-crust bg-paper p-2 has-[input:focus-visible]:border-tandoor" onSubmit={(e) => { e.preventDefault(); if (!busy) send(input); }}>
              {voice.supported && (
                <button type="button" aria-label={voice.listening ? "Stop listening" : "Speak your order"} aria-pressed={voice.listening} disabled={busy}
                  className={`grid size-11 shrink-0 place-items-center rounded-full ${voice.listening ? "bg-chilli text-white" : "bg-saffron"}`} onClick={() => voice.listen(lang)}>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.400" strokeLinecap="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg>
                </button>
              )}
              <input value={voice.listening ? voice.heard : input} readOnly={voice.listening} onChange={(e) => setInput(e.target.value)} maxLength={1000}
                aria-label="Message Genie" placeholder={voice.listening ? "Listening…" : "Something spicy under ₹300…"} className="min-w-0 flex-1 bg-transparent px-2 py-2 outline-none!" />
              {busy ? <button type="button" className="btn-soft" onClick={() => stop()}>Stop</button> : <button className="btn" disabled={!input.trim()}>Send</button>}
            </form>
            <div className="flex flex-wrap gap-x-5 gap-y-1 px-2 text-sm text-cocoa">
              {voice.supported && (
                <label>Mic language <select value={lang} onChange={(e) => setLang(e.target.value)} className="rounded bg-transparent font-bold text-ink"><option value="en-IN">English / Hinglish</option><option value="hi-IN">हिन्दी</option></select></label>
              )}
              <label className="flex items-center gap-1.5"><input type="checkbox" className="accent-tandoor" checked={speakReplies} onChange={(e) => { setSpeakReplies(e.target.checked); if (!e.target.checked) voice.hush(); }} />Read replies aloud</label>
              {messages.length > 0 && <button className="font-bold underline underline-offset-4" disabled={busy} onClick={() => { setMessages([]); try { localStorage.removeItem(store); } catch {} }}>New chat</button>}
            </div>
          </div>
        </main>
        <aside className={`min-h-0 overflow-y-auto bg-paper lg:block lg:rounded-[2rem] ${cartOpen ? "block" : "hidden"}`} aria-label="Cart">
          <CartPanel cart={cart} setCart={setCart} onOrdered={onOrdered} />
        </aside>
      </div>
    </div>
  );
}

function readError(e: Error) {
  try { return JSON.parse(e.message).message as string; } catch { return e.message.length < 160 ? e.message : "Genie is having trouble. Please try again."; }
}

function Bubble({ m, last, busy, send, addDish }: { m: UIMessage; last: boolean; busy: boolean; send: (t: string) => void; addDish: (d: FoundDish) => void }) {
  if (m.role === "user")
    return <p className="ml-auto w-fit max-w-[85%] rounded-3xl rounded-br-md bg-saffron px-4 py-2.5 font-semibold break-words whitespace-pre-wrap">{textOf(m)}</p>;

  const tools = toolParts(m);
  const good = (name: string) => tools.filter((t) => t.toolName === name && t.output && !t.output.error).at(-1)?.output;
  const placed: Order | undefined = good("place_order") ?? (m.parts.find((p) => p.type === "data-order") as { data: Order } | undefined)?.data;
  const tracked: Order | undefined = placed ?? good("track_order") ?? good("cancel_order");
  const preview = good("preview_order");
  const askAgain = tools.some((t) => t.output?.error === "SECOND_CONFIRMATION_REQUIRED");
  const canConfirm = last && !busy && !placed && (preview || askAgain);
  const search = !preview && !placed ? good("search_restaurants") : undefined;
  const found: FoundDish[] = (search?.results ?? []).map((r: any) => ({ ...r.matching_dishes[0], from: r.name })).slice(0, 4);

  return (
    <article className="space-y-3">
      {tools.length > 0 && <ToolTrace parts={tools} />}
      {textOf(m) && (
        <div className="flex items-start gap-2.5">
          <span className="mt-0.5 shrink-0"><Handi size={34} busy={last && busy} /></span>
          <p className="w-fit max-w-[90%] rounded-3xl rounded-tl-md bg-paper px-4 py-2.5 break-words whitespace-pre-wrap">{rich(textOf(m))}</p>
        </div>
      )}
      {found.length > 0 && !busy && last && (
        <ul className="grid gap-2 sm:grid-cols-2">
          {found.map((d) => (
            <li key={d.id} className="flex items-center gap-3 rounded-2xl border-[1.5px] border-crust bg-paper p-3">
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1.5 font-bold leading-tight"><VegMark type={d.veg_type} />{d.name}</p>
                <p className="mt-0.5 text-sm text-cocoa">{rupees(d.price)}, {d.eta_minutes} min <Spice level={d.spice_level} /><br />{d.from}</p>
              </div>
              <button className="btn-soft" aria-label={`Add ${d.name} from ${d.from}`} onClick={() => addDish(d)}>Add</button>
            </li>
          ))}
        </ul>
      )}
      {canConfirm && (
        <div className="flex flex-wrap gap-2.5">
          <button className="btn" onClick={() => send("Yes, place the order")}>{askAgain ? "Yes, I'm sure" : `Yes, order for ${rupees(preview.total)}`}</button>
          <button className="btn-soft" onClick={() => send("Show me something else")}>Something else</button>
        </div>
      )}
      {tracked && <OrderCard key={tracked.order_id} id={tracked.order_id} initial={tracked} />}
    </article>
  );
}
