"use client";
import { useState } from "react";
import { api, problem } from "./api";
import { Alert } from "./bits";
import { ProfileFields, readProfile, type ProfileValues } from "./ProfileFields";

export function ProfilePage({ cities, allergens, start }: { cities: Record<string, string[]>; allergens: string[]; start: ProfileValues }) {
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [token, setToken] = useState("");
  const url = typeof window === "undefined" ? "" : `${location.origin}/mcp`;
  const config = JSON.stringify({ mcpServers: { twiggy: { url, headers: { Authorization: `Bearer ${token}` } } } }, null, 2);

  return (
    <main className="mx-auto max-w-2xl space-y-6 px-4 py-6">
      <h1 className="text-4xl font-extrabold">Your profile</h1>
      <form className="space-y-5 rounded-[2rem] bg-paper p-6" onChange={() => setMessage("")} onSubmit={(e) => {
        e.preventDefault();
        setError("");
        api("/api/profile", "PUT", readProfile(new FormData(e.currentTarget))).then(() => setMessage("Saved")).catch((x) => setError(problem(x)));
      }}>
        <ProfileFields cities={cities} allergens={allergens} start={start} />
        <Alert>{error}</Alert>
        <div className="flex items-center gap-4"><button className="btn">Save</button><span role="status" className="font-bold text-leaf">{message}</span></div>
      </form>
      <section className="space-y-3 rounded-[2rem] bg-paper p-6">
        <h2 className="text-2xl font-bold">Order from Claude, Cursor and others</h2>
        <p>Make a personal token, then paste the settings into any assistant that supports MCP. It can order as you, so keep it private.</p>
        <button className="btn-soft" onClick={() => api<{ token: string }>("/api/mcp-token", "POST").then((t) => setToken(t.token)).catch((x) => setError(problem(x)))}>
          {token ? "Make a new token" : "Create my token"}
        </button>
        <p className="text-sm text-cocoa">Making a new token switches off the old one.</p>
        {token && <><p className="font-bold">Copy this now. It won't be shown again.</p><pre className="overflow-auto rounded-2xl bg-cream p-4 text-xs select-all">{config}</pre></>}
      </section>
    </main>
  );
}
