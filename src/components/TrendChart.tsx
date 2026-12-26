"use client";

import { useState } from "react";
import type { TrendPoint } from "@/lib/insights";

const W = 640, H = 220, L = 44, R = 12, T = 14, B = 34;
const day = (iso: string) => new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" }).format(new Date(iso));

/** Average stars over time. Periods with no reviews leave a gap instead of a made-up point. */
export function TrendChart({ points }: { points: TrendPoint[] }) {
  const [at, setAt] = useState<number | null>(null);
  const values = points.flatMap((p) => (p.average === null ? [] : [p.average]));
  if (values.length < 2) return <p className="py-10 text-center text-soft">Not enough reviews yet to draw a line.</p>;
  const low = Math.max(1, Math.floor(Math.min(...values) * 2 - 0.4) / 2);
  const x = (i: number) => L + (i * (W - L - R)) / (points.length - 1);
  const y = (v: number) => T + ((5 - v) / (5 - low)) * (H - T - B);
  const lines: string[] = [];
  let open = "";
  points.forEach((p, i) => {
    if (p.average === null) { if (open) lines.push(open); open = ""; }
    else open += `${open ? "L" : "M"}${x(i).toFixed(1)} ${y(p.average).toFixed(1)}`;
  });
  if (open) lines.push(open);
  const ticks = [low, (low + 5) / 2, 5];
  const last = points.findLastIndex((p) => p.average !== null);
  const shown = at ?? last;
  const p = points[shown];

  return (
    <figure>
      <figcaption className="mb-2 text-sm text-soft" aria-live="polite">
        <b className="text-ink">{p.average === null ? "No reviews" : `${p.average.toFixed(1)} stars`}</b> from {day(p.from)}, {p.reviews}{" "}
        {p.reviews === 1 ? "review" : "reviews"}
      </figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full touch-pan-y" role="img" aria-label={`Average stars from ${day(points[0].from)}: ${values.map((v) => v.toFixed(1)).join(", ")}`} onPointerLeave={() => setAt(null)}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke="#e3e1db" />
            <text x={0} y={y(t) + 5} className="fill-soft text-[24px] sm:text-[15px]">{Number.isInteger(t) ? t : t.toFixed(1)}</text>
          </g>
        ))}
        <line x1={x(shown)} x2={x(shown)} y1={T} y2={H - B} stroke="#17130e" strokeDasharray="2 4" opacity={at === null ? 0 : 0.5} />
        {lines.map((d) => <path key={d} d={d} fill="none" stroke="#17130e" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />)}
        {p.average !== null && <circle cx={x(shown)} cy={y(p.average)} r="6" fill="#ffc93c" stroke="#17130e" strokeWidth="2.5" />}
        <text x={L} y={H - 4} className="fill-soft text-[24px] sm:text-[15px]">{day(points[0].from)}</text>
        <text x={W - R} y={H - 4} className="fill-soft text-[24px] sm:text-[15px]" textAnchor="end">Today</text>
        {points.map((q, i) => (
          <rect key={q.from} x={x(i) - (W - L - R) / points.length / 2} y={0} width={(W - L - R) / points.length} height={H} fill="transparent" onPointerEnter={() => setAt(i)} onPointerDown={() => setAt(i)} />
        ))}
      </svg>
    </figure>
  );
}
