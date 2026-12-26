export function Handi({ size = 40, busy = false }: { size?: number; busy?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <g className={busy ? "steam" : undefined} fill="none" stroke="#ffa726" strokeWidth="2.6" strokeLinecap="round">
        <path d="M17 14c-3-3 3-5 0-9" /><path d="M24 13c-3-3 3-6 0-10" /><path d="M31 14c-3-3 3-5 0-9" />
      </g>
      <path d="M8 21h32c1 0 1.600 1 1.200 2-.6 1.500-2 2.300-3 2.700C40 38 33 44 24 44S8 38 9.800 25.700c-1-.4-2.400-1.200-3-2.700-.4-1 .2-2 1.200-2Z" fill="#c4450c" />
      <path d="M12 18.500h24" stroke="#3a1d10" strokeWidth="3.200" strokeLinecap="round" />
      <circle cx="19" cy="31" r="1.900" fill="#fff5e6" /><circle cx="29" cy="31" r="1.900" fill="#fff5e6" />
      <path d="M19.500 35.500c2.600 2.600 6.400 2.600 9 0" stroke="#fff5e6" strokeWidth="2.200" strokeLinecap="round" fill="none" />
    </svg>
  );
}

export function VegMark({ type }: { type: string }) {
  const color = type === "veg" ? "#2b7348" : type === "egg" ? "#a86400" : "#b3261e";
  const label = type === "veg" ? "Vegetarian" : type === "egg" ? "Contains egg" : "Non-vegetarian";
  return (
    <svg width="15" height="15" viewBox="0 0 16 16" role="img" aria-label={label} className="shrink-0">
      <rect x="1" y="1" width="14" height="14" rx="2" fill="white" stroke={color} strokeWidth="2" /><circle cx="8" cy="8" r="3.500" fill={color} />
    </svg>
  );
}

export function Spice({ level }: { level: number }) {
  if (!level) return null;
  return <span role="img" aria-label={`Spice ${level} of 5`} title={`Spice ${level} of 5`} className="text-xs">{"🌶️".repeat(level)}</span>;
}

export function Alert({ children }: { children: React.ReactNode }) {
  return children ? <p role="alert" className="rounded-2xl bg-chilli-soft px-4 py-2.5 text-sm font-semibold text-chilli">{children}</p> : null;
}
