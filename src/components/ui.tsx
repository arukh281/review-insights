/** Shared building blocks. No state in here, so server and client pages can both use them. */
import Link from "next/link";
import type { ReactNode } from "react";
import { BAND_LABEL, RANGES, type Band } from "@/lib/insightLabels";
import type { TopicTag } from "@/lib/topics";

export function PageHead({ title, children, side }: { title: ReactNode; children?: ReactNode; side?: ReactNode }) {
  return (
    <header className="mb-7 flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
      <div>
        <h1 className="h-page">{title}</h1>
        {children && <p className="mt-2 max-w-[60ch] text-soft">{children}</p>}
      </div>
      {side}
    </header>
  );
}

const BAND_CLASS: Record<Band, string> = {
  fix: "bg-fix-wash text-fix",
  watch: "bg-watch-wash text-watch",
  good: "bg-good-wash text-good",
  none: "bg-wash text-soft",
};
export const bandText: Record<Band, string> = { fix: "text-fix", watch: "text-watch", good: "text-good", none: "text-soft" };
export const bandWash = BAND_CLASS;

export function BandChip({ band }: { band: Band }) {
  return <span className={`chip ${BAND_CLASS[band]}`}>{BAND_LABEL[band]}</span>;
}

/** Up or down in points. Says it in words too, so colour is never the only sign. */
export function Change({ value, }: { value: number | null }) {
  if (value === null) return null;
  if (Math.abs(value) < 1) return <span className="text-sm text-soft">No change</span>;
  return (
    <span className={`whitespace-nowrap text-sm font-bold ${value > 0 ? "text-good" : "text-fix"}`}>
      {value > 0 ? "Up" : "Down"} {Math.abs(Math.round(value))} {Math.abs(Math.round(value)) === 1 ? "point" : "points"}
    </span>
  );
}

const STAR = "M12 2.2l2.95 6.3 6.85.85-5.05 4.7 1.35 6.8L12 17.5l-6.1 3.35 1.35-6.8L2.2 9.35l6.85-.85z";
export function Stars({ value, size = 16 }: { value: number; size?: number }) {
  return (
    <span className="inline-flex shrink-0 gap-0.5 align-middle" role="img" aria-label={`${value} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <svg key={n} width={size} height={size} viewBox="0 0 24 24" aria-hidden>
          <path d={STAR} fill={n <= value ? "#17130e" : "none"} stroke={n <= value ? "#17130e" : "#a8a398"} strokeWidth="1.6" strokeLinejoin="round" />
        </svg>
      ))}
    </span>
  );
}

/** Review text with the exact words behind each topic marked. */
export function MarkedText({ text, topics }: { text: string; topics: Pick<TopicTag, "quote" | "kind">[] }) {
  const spans = topics
    .flatMap((t) => {
      if (!t.quote || t.kind === "mention") return [];
      const start = text.indexOf(t.quote);
      return start < 0 ? [] : [{ start, end: start + t.quote.length, kind: t.kind }];
    })
    .sort((a, b) => a.start - b.start || Number(b.kind === "complaint") - Number(a.kind === "complaint"));
  const out: ReactNode[] = [];
  let at = 0;
  for (const s of spans) {
    if (s.start < at) continue;
    out.push(text.slice(at, s.start));
    out.push(
      <mark key={s.start} className={`mark mark-${s.kind}`}>
        {text.slice(s.start, s.end)}
      </mark>
    );
    at = s.end;
  }
  out.push(text.slice(at));
  return <>{out}</>;
}

/** Keeps the other filters in the address when one changes. */
export function hrefWith(path: string, current: Record<string, string | undefined>, change: Record<string, string | undefined>) {
  const query = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...current, ...change })) if (v) query.set(k, v);
  const s = query.toString();
  return s ? `${path}?${s}` : path;
}

export function Tabs({ label, items }: { label: string; items: Array<{ href: string; label: ReactNode; on: boolean }> }) {
  return (
    <nav aria-label={label} className="-mx-1 flex max-w-full gap-1 overflow-x-auto px-1 py-1">
      {items.map((i) => (
        <Link
          key={i.href}
          href={i.href}
          scroll={false}
          aria-current={i.on ? "true" : undefined}
          className={`inline-flex min-h-11 items-center whitespace-nowrap rounded-[9px] px-3.5 text-[0.9375rem] font-bold ${
            i.on ? "bg-ink text-white" : "text-soft hover:bg-wash hover:text-ink"
          }`}
        >
          {i.label}
        </Link>
      ))}
    </nav>
  );
}

export function RangeTabs({ path, current, days }: { path: string; current: Record<string, string | undefined>; days: number }) {
  return (
    <Tabs
      label="Time range"
      items={RANGES.map((r) => ({
        href: hrefWith(path, current, { days: r.days === 30 ? undefined : String(r.days), page: undefined }),
        label: r.label,
        on: r.days === days,
      }))}
    />
  );
}

export function BrandTabs({ path, current, brands, brandId }: { path: string; current: Record<string, string | undefined>; brands: { id: string; name: string }[]; brandId?: string }) {
  if (brands.length < 2) return null;
  return (
    <Tabs
      label="Brand"
      items={[{ id: "", name: "All brands" }, ...brands].map((b) => ({
        href: hrefWith(path, current, { brand: b.id || undefined, outlet: undefined, page: undefined }),
        label: b.name,
        on: (brandId ?? "") === b.id,
      }))}
    />
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="card px-6 py-12 text-center">
      <h2 className="h-section">{title}</h2>
      {children && <div className="mx-auto mt-2 max-w-[46ch] text-soft">{children}</div>}
    </div>
  );
}
