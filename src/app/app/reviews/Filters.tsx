import Form from "next/form";
import Link from "next/link";
import type { Brand } from "@/lib/workspace";
import { RANGES } from "@/lib/insightLabels";
import { TOPICS } from "@/lib/topics";

export type FilterValues = { brand?: string; outlet?: string; topic?: string; stars?: string; q?: string };

export function Filters({ brands, v, view, days }: { brands: Brand[]; v: FilterValues; view?: string; days: number }) {
  const id = "filter";
  const active = Object.values(v).filter(Boolean).length;
  const many = brands.length > 1;
  const shown = brands.filter((b) => !v.brand || b.id === v.brand);
  return (
    <details className="open:basis-full" key={JSON.stringify([v, view, days])}>
      <summary className="btn btn-line list-none [&::-webkit-details-marker]:hidden">Filter{active ? ` (${active})` : ""}</summary>
      <Form action="/app/reviews" scroll={false} className="mt-3 grid gap-4 rounded-[14px] bg-wash p-5 sm:grid-cols-2">
      {view && <input type="hidden" name="view" value={view} />}
      {many && (
        <div>
          <label className="label" htmlFor={`${id}-brand`}>Brand</label>
          <select id={`${id}-brand`} name="brand" defaultValue={v.brand ?? ""} className="field">
            <option value="">All brands</option>
            {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        </div>
      )}
      <div>
        <label className="label" htmlFor={`${id}-outlet`}>Outlet</label>
        <select id={`${id}-outlet`} name="outlet" defaultValue={v.outlet ?? ""} className="field">
          <option value="">All outlets</option>
          {many
            ? shown.map((b) => (
                <optgroup key={b.id} label={b.name}>
                  {b.outlets.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
                </optgroup>
              ))
            : shown.flatMap((b) => b.outlets).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
        </select>
      </div>
      <div>
        <label className="label" htmlFor={`${id}-topic`}>Topic</label>
        <select id={`${id}-topic`} name="topic" defaultValue={v.topic ?? ""} className="field">
          <option value="">All topics</option>
          {TOPICS.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
        </select>
      </div>
      <div>
        <label className="label" htmlFor={`${id}-stars`}>Stars</label>
        <select id={`${id}-stars`} name="stars" defaultValue={v.stars ?? ""} className="field">
          <option value="">Any</option>
          {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} {n === 1 ? "star" : "stars"}</option>)}
        </select>
      </div>
      <div>
        <label className="label" htmlFor={`${id}-q`}>Words in the review</label>
        <input id={`${id}-q`} name="q" type="search" maxLength={100} defaultValue={v.q ?? ""} className="field" />
      </div>
      <div>
        <label className="label" htmlFor={`${id}-days`}>Time</label>
        <select id={`${id}-days`} name="days" defaultValue={days} className="field">
          {RANGES.map((r) => <option key={r.days} value={r.days}>Last {r.label.replace(/^1 /, "")}</option>)}
        </select>
      </div>
      <div className="flex items-center gap-4 sm:col-span-2">
        <button type="submit" className="btn btn-ink">Show reviews</button>
        <Link href={view ? `/app/reviews?view=${view}` : "/app/reviews"} scroll={false} className="link inline-flex min-h-11 items-center">Clear</Link>
      </div>
      </Form>
    </details>
  );
}
