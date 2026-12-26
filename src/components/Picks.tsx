"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";
import { RANGES } from "@/lib/insightLabels";

/** Brand and time, as two quiet boxes. Changing one reloads the page with it. */
export function Picks({ days, brands = [], brandId }: { days: number; brands?: { id: string; name: string }[]; brandId?: string }) {
  const path = usePathname();
  const query = useSearchParams();
  const router = useRouter();
  const [busy, start] = useTransition();
  const set = (key: string, value: string) => {
    const next = new URLSearchParams(query);
    if (value) next.set(key, value);
    else next.delete(key);
    const s = next.toString();
    start(() => router.push(s ? `${path}?${s}` : path, { scroll: false }));
  };
  return (
    <div className={`flex flex-wrap gap-2 ${busy ? "opacity-60" : ""}`}>
      {brands.length > 1 && (
        <select aria-label="Brand" className="pick" value={brandId ?? ""} onChange={(e) => set("brand", e.target.value)}>
          <option value="">All brands</option>
          {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
      )}
      <select aria-label="Time range" className="pick" value={days} onChange={(e) => set("days", e.target.value === "30" ? "" : e.target.value)}>
        {RANGES.map((r) => <option key={r.days} value={r.days}>Last {r.label.replace(/^1 /, "")}</option>)}
      </select>
    </div>
  );
}
