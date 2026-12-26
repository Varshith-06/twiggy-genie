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
import { CONFIRM_TEXT, LANGUAGES, isLanguage, spokenLanguage } from "@/lib/language";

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
  const [language, setLanguage] = useState("auto");
  const languageRef = useRef(language);
  languageRef.current = language;
  const [checkIt, setCheckIt] = useState(false);
  const [notice, setNotice] = useState("");
  const [cartOpen, setCartOpen] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const store = `genie:${user.id}`;

  const refreshCart = useCallback(() => api<Cart>("/api/cart").then(setCart).catch((e) => setNotice(problem(e))), []);
  const speakRef = useRef<(id: string, t: string) => void>(() => {});
  const { messages, sendMessage, setMessages, status, stop, error, regenerate } = useChat({
    transport: new DefaultChatTransport({ api: "/api/chat", body: () => ({ language: languageRef.current }) }),
    throttle: 50,
    onFinish: ({ message, isAbort, isError }) => {
      void refreshCart();
      if (!isAbort && !isError) speakRef.current(message.id, textOf(message));
    },
  });
  const busy = status === "submitted" || status === "streaming";

  const send = useCallback((text: string) => {
    if (!text.trim()) return;
    setNotice("");
    setInput("");
    setCheckIt(false);
    void sendMessage({ text: text.trim().slice(0, 1000) });
  }, [sendMessage]);

  const voice = useVoice((t) => {
    setInput((old) => `${old.trim()} ${t}`.trim().slice(0, 1000));
    setCheckIt(true);
    requestAnimationFrame(() => box.current?.focus());
  });
  const recording = voice.state === "recording";
  const canSpeak = (t: string) => !!LANGUAGES[spokenLanguage(t, isLanguage(language) ? language : undefined)].voice;
  speakRef.current = (id, t) => { if (speakReplies && canSpeak(t)) void voice.speak(id, t, language); };

  useEffect(() => {
    try { const l = localStorage.getItem("genie:language"); if (isLanguage(l)) setLanguage(l); } catch {}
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
              {messages.map((m, i) => <Bubble key={m.id} m={m} last={i === messages.length - 1} busy={busy} send={send} addDish={addDish} speaking={voice.speaking === m.id} onSpeak={canSpeak(textOf(m)) ? () => (voice.speaking === m.id ? voice.hush() : void voice.speak(m.id, textOf(m), language)) : undefined} />)}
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
            <form className="flex items-center gap-2 rounded-[2rem] border-[1.5px] border-crust bg-paper p-2 has-[textarea:focus-visible]:border-tandoor" onSubmit={(e) => { e.preventDefault(); if (!busy) send(input); }}>
              {voice.supported && (
                <button type="button" aria-label={recording ? "Stop recording" : "Speak your order"} aria-pressed={recording} disabled={busy || voice.state === "working"}
                  className={`grid size-11 shrink-0 place-items-center self-end rounded-full transition-shadow duration-100 ${recording ? "bg-chilli text-white" : "bg-saffron"}`}
                  style={recording ? { boxShadow: `0 0 0 ${2 + voice.level * 12}px var(--color-chilli-soft)` } : undefined}
                  onClick={() => (recording ? voice.stop() : void voice.record(language))}>
                  {recording ? (
                    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><rect x="2" y="2" width="12" height="12" rx="2" fill="currentColor" /></svg>
                  ) : (
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg>
                  )}
                </button>
              )}
              <textarea ref={box} dir="auto" rows={1} value={input} onChange={(e) => setInput(e.target.value)} maxLength={1000} aria-label="Message Genie"
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); if (!busy) send(input); } }}
                placeholder={recording ? "Listening…" : voice.state === "working" ? "Writing it down…" : "Spicy, under ₹300…"}
                className="field-sizing-content max-h-36 min-w-0 flex-1 resize-none bg-transparent px-2 py-2.5 outline-none!" />
              {busy ? <button type="button" className="btn-soft" onClick={() => stop()}>Stop</button> : <button className="btn" disabled={!input.trim()}>Send</button>}
            </form>
            {checkIt && input && <p role="status" className="px-3 text-sm font-semibold">Check what I heard, fix anything, then press Send.</p>}
            <div className="flex flex-wrap gap-x-5 gap-y-1 px-2 text-sm text-cocoa">
              <label>Language <select value={language} className="rounded bg-transparent font-bold text-ink"
                onChange={(e) => { setLanguage(e.target.value); try { localStorage.setItem("genie:language", e.target.value); } catch {} }}>
                <option value="auto">Match mine</option>
                {Object.entries(LANGUAGES).map(([id, l]) => <option key={id} value={id}>{l.label === id ? id : `${l.label} (${id})`}</option>)}
              </select></label>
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

function Bubble({ m, last, busy, send, addDish, speaking, onSpeak }: { m: UIMessage; last: boolean; busy: boolean; send: (t: string) => void; addDish: (d: FoundDish) => void; speaking: boolean; onSpeak?: () => void }) {
  if (m.role === "user")
    return <p dir="auto" className="ml-auto w-fit max-w-[85%] rounded-3xl rounded-br-md bg-saffron px-4 py-2.5 font-semibold break-words whitespace-pre-wrap">{textOf(m)}</p>;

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
          <p dir="auto" className="w-fit max-w-[90%] rounded-3xl rounded-tl-md bg-paper px-4 py-2.5 break-words whitespace-pre-wrap">{rich(textOf(m))}</p>
          {onSpeak && !(last && busy) && (
            <button type="button" aria-label={speaking ? "Stop reading" : "Read this aloud"} aria-pressed={speaking} onClick={onSpeak} className={`grid size-9 shrink-0 place-items-center rounded-full ${speaking ? "bg-saffron" : "text-cocoa hover:bg-paper"}`}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500Z" /><path d="M15.500 9a4 4 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11" /></svg>
            </button>
          )}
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
          <button className="btn" onClick={() => send(CONFIRM_TEXT)}>{askAgain ? "Yes, I'm sure" : `Yes, order for ${rupees(preview.total)}`}</button>
          <button className="btn-soft" onClick={() => send("Show me something else")}>Something else</button>
        </div>
      )}
      {tracked && <OrderCard key={tracked.order_id} id={tracked.order_id} initial={tracked} />}
    </article>
  );
}
