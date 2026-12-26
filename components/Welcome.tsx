"use client";
import { useState } from "react";
import { api, problem } from "./api";
import { Alert, Handi } from "./bits";
import { ProfileFields, readProfile } from "./ProfileFields";

export function Welcome({ cities, allergens }: { cities: Record<string, string[]>; allergens: string[] }) {
  const [mode, setMode] = useState<"signup" | "login">("signup");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function go(url: string, data: unknown) {
    setBusy(true);
    setError("");
    try {
      await api(url, "POST", data);
      location.assign("/");
    } catch (e) {
      setError(problem(e));
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto grid max-w-6xl gap-10 px-5 py-10 lg:grid-cols-[1fr_minmax(0,31rem)] lg:items-start lg:py-16">
      <section className="lg:sticky lg:top-16">
        <div className="flex items-center gap-3 font-display text-2xl font-bold"><Handi size={48} />Twiggy Genie</div>
        <h1 className="mt-8 text-5xl font-extrabold sm:text-6xl">Bhook lagi? <span className="text-tandoor">Just say it.</span></h1>
        <p className="mt-5 max-w-md text-lg">Tell Genie what you feel like. It finds the dish, checks it against your allergies, and orders only when you say yes.</p>
        <div className="mt-8 max-w-md space-y-3" aria-label="Example conversation">
          <p className="ml-auto w-fit max-w-[85%] rounded-3xl rounded-br-md bg-saffron px-4 py-2.5 font-semibold">Something spicy under ₹300, in 30 minutes. No peanuts.</p>
          <p className="w-fit max-w-[85%] rounded-3xl rounded-bl-md bg-paper px-4 py-2.5">Found one that fits, with no peanuts. Shall I order it?</p>
          <p className="ml-auto w-fit rounded-3xl rounded-br-md bg-saffron px-4 py-2.5 font-semibold">Haan, kar do</p>
        </div>
        <button className="btn-soft mt-8" disabled={busy} onClick={() => go("/api/auth/guest", {})}>Try it without signing up</button>
      </section>

      <section className="rounded-[2rem] bg-paper p-6 sm:p-8">
        <h2 className="text-3xl font-bold">{mode === "signup" ? "Set your table" : "Welcome back"}</h2>
        <form
          className="mt-5 space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            void go(`/api/auth/${mode}`, mode === "signup" ? readProfile(f) : Object.fromEntries(f));
          }}
        >
          {mode === "signup" && (
            <label className="block font-bold">Your name<input name="name" required maxLength={60} autoComplete="name" className="field mt-1 font-normal" /></label>
          )}
          <label className="block font-bold">Email<input name="email" type="email" required autoComplete="email" className="field mt-1 font-normal" /></label>
          <label className="block font-bold">Password
            <input name="password" type="password" required minLength={mode === "signup" ? 8 : undefined} autoComplete={mode === "signup" ? "new-password" : "current-password"} className="field mt-1 font-normal" />
            {mode === "signup" && <span className="text-sm font-normal text-cocoa">At least 8 characters</span>}
          </label>
          {mode === "signup" && (
            <ProfileFields cities={cities} allergens={allergens} start={{ diet: "veg", allergens: [], city: "Bengaluru", area: cities.Bengaluru[0], address: "", budget: 500 }} />
          )}
          <Alert>{error}</Alert>
          <button className="btn w-full" disabled={busy}>{busy ? "One moment…" : mode === "signup" ? "Create account" : "Log in"}</button>
        </form>
        <button className="mt-4 font-bold text-tandoor underline underline-offset-4" onClick={() => { setMode(mode === "signup" ? "login" : "signup"); setError(""); }}>
          {mode === "signup" ? "I already have an account" : "Create a new account"}
        </button>
      </section>
    </main>
  );
}
