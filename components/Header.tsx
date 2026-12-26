"use client";
import Link from "next/link";
import { api } from "./api";
import { Handi } from "./bits";

export function Header({ children }: { children?: React.ReactNode }) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-x-5 gap-y-1 px-4 py-3 sm:px-6">
      <Link href="/" className="flex items-center gap-2 font-display text-xl font-bold"><Handi size={36} />Twiggy Genie</Link>
      <nav className="flex flex-wrap items-center gap-x-5 font-bold">
        {children}
        <Link href="/orders" className="hover:text-tandoor">Orders</Link>
        <Link href="/profile" className="hover:text-tandoor">Profile</Link>
        <button className="hover:text-tandoor" onClick={() => api("/api/auth/logout", "POST").finally(() => location.assign("/"))}>Log out</button>
      </nav>
    </header>
  );
}
