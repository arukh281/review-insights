"use client";

import Link from "next/link";
import { useTransition } from "react";
import { markAlertsRead } from "@/app/actions/reviews";

/** News that is not a serious review: those have their own red band. */
export function Notices({ items }: { items: { id: string; title: string; body: string; href: string | null }[] }) {
  const [busy, start] = useTransition();
  if (items.length === 0) return null;
  return (
    <section aria-label="News" className="mb-5 flex flex-wrap items-start justify-between gap-x-6 gap-y-3 rounded-[14px] bg-wash px-5 py-4">
      <ul className="grid gap-2">
        {items.map((n) => (
          <li key={n.id}>
            {n.href ? <Link href={n.href} className="link">{n.title}</Link> : <b>{n.title}</b>} <span className="text-soft">{n.body}</span>
          </li>
        ))}
      </ul>
      <button className="min-h-11 text-sm font-bold underline underline-offset-4" disabled={busy} onClick={() => start(() => markAlertsRead())}>
        Clear
      </button>
    </section>
  );
}
