import Form from "next/form";
import Link from "next/link";
import type { Brand } from "@/lib/workspace";
import { TOPICS } from "@/lib/topics";

export type FilterValues = { brand?: string; outlet?: string; topic?: string; stars?: string; q?: string };

function Fields({ id, brands, v, keep }: { id: string; brands: Brand[]; v: FilterValues; keep: Record<string, string | undefined> }) {
  const clear = new URLSearchParams(Object.entries(keep).filter((e): e is [string, string] => Boolean(e[1]))).toString();
  const many = brands.length > 1;
  const shown = brands.filter((b) => !v.brand || b.id === v.brand);
  return (
    /* The key makes the boxes follow the address when a link changes it. */
    <Form key={JSON.stringify(v)} action="/app/reviews" scroll={false} className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
      {Object.entries(keep).map(([k, value]) => value && <input key={k} type="hidden" name={k} value={value} />)}
      {many && (
        <div className="sm:w-40">
          <label className="label" htmlFor={`${id}-brand`}>Brand</label>
          <select id={`${id}-brand`} name="brand" defaultValue={v.brand ?? ""} className="field">
            <option value="">All brands</option>
            {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        </div>
      )}
      <div className="sm:w-40">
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
      <div className="sm:w-36">
        <label className="label" htmlFor={`${id}-topic`}>Topic</label>
        <select id={`${id}-topic`} name="topic" defaultValue={v.topic ?? ""} className="field">
          <option value="">All topics</option>
          {TOPICS.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
        </select>
      </div>
      <div className="sm:w-28">
        <label className="label" htmlFor={`${id}-stars`}>Stars</label>
        <select id={`${id}-stars`} name="stars" defaultValue={v.stars ?? ""} className="field">
          <option value="">Any</option>
          {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} {n === 1 ? "star" : "stars"}</option>)}
        </select>
      </div>
      <div className="sm:min-w-36 sm:flex-1">
        <label className="label" htmlFor={`${id}-q`}>Words in the review</label>
        <input id={`${id}-q`} name="q" type="search" maxLength={100} defaultValue={v.q ?? ""} className="field" />
      </div>
      <div className="flex items-center gap-4">
        <button type="submit" className="btn btn-ink">Apply</button>
        <Link href={clear ? `/app/reviews?${clear}` : "/app/reviews"} scroll={false} className="link inline-flex min-h-11 items-center">
          Clear
        </Link>
      </div>
    </Form>
  );
}

export function Filters(props: { brands: Brand[]; v: FilterValues; keep: Record<string, string | undefined> }) {
  const active = Object.values(props.v).filter(Boolean).length;
  return (
    <>
      <details className="card px-4 sm:hidden">
        <summary className="flex min-h-12 items-center font-bold">Filters{active ? ` (${active} on)` : ""}</summary>
        <div className="pb-4 pt-1">
          <Fields id="phone" {...props} />
        </div>
      </details>
      <div className="hidden sm:block">
        <Fields id="wide" {...props} />
      </div>
    </>
  );
}
