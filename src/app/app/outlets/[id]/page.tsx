import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Picks } from "@/components/Picks";
import { Change, Empty, MarkedText, PageHead, Score } from "@/components/ui";
import { TrendChart } from "@/components/TrendChart";
import { FIRST_STEP, getOverview, parseDays, type TopicScore } from "@/lib/insights";
import { getWorkspace } from "@/lib/workspace";
import { excerpt } from "../excerpt";

export const metadata: Metadata = { title: "Outlet" };

type Props = { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> };

/** Most urgent first, then the lowest score. Topics without a score go last. */
const order = (a: TopicScore, b: TopicScore) =>
  b.urgency - a.urgency || (a.band === "none" ? 101 : (a.score ?? 101)) - (b.band === "none" ? 101 : (b.score ?? 101));

export default async function OutletPage({ params, searchParams }: Props) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const { user, outlets } = await getWorkspace();
  const outlet = outlets.find((o) => o.id === id);
  if (!outlet) notFound();
  const days = parseDays(sp.days);
  const [data, brand] = await Promise.all([
    getOverview(user.id, outlets, { days, outletId: outlet.id }),
    getOverview(user.id, outlets, { days, brandId: outlet.brandId }),
  ]);
  const { totals } = data;
  const topics = [...data.topics].sort(order);

  const weakest = data.topics.filter((t) => t.band !== "none").sort((a, b) => (a.score ?? 0) - (b.score ?? 0))[0];
  const best = weakest
    ? brand.outlets
        .filter((o) => o.outletId !== outlet.id)
        .flatMap((o) => {
          const t = o.topics.find((x) => x.id === weakest.id);
          return t && t.band !== "none" && t.score !== null ? [{ id: o.outletId, name: o.outletName, score: t.score }] : [];
        })
        .sort((a, b) => b.score - a.score)[0]
    : undefined;
  const learnFrom = best && weakest && best.score - (weakest.score ?? 0) >= 10 ? best : null;

  const scored = topics.filter((t) => t.band !== "none");
  const few = topics.filter((t) => t.band === "none").map((t) => t.label.toLowerCase());

  return (
    <div className="max-w-[760px]">
      <Link href={`/app/outlets?days=${days}`} className="link mb-2 inline-flex min-h-11 items-center">All outlets</Link>
      <PageHead title={outlet.name} side={<Picks days={days} />}>{outlet.brandName}</PageHead>

      {totals.reviews === 0 ? (
        <Empty title="No reviews in this time">Try a longer time.</Empty>
      ) : (
        <>
          <p className="mb-8 flex flex-wrap items-baseline gap-x-4">
            {totals.band !== "none" && <span className="text-5xl font-black tracking-[-0.04em] tabular-nums">{totals.score}<span className="text-lg font-bold tracking-normal"> / 100</span></span>}
            <span className="text-soft">{totals.reviews.toLocaleString("en-IN")} {totals.reviews === 1 ? "review" : "reviews"}, {totals.average?.toFixed(1)} stars</span>
          </p>

          <div className="border-b border-line">
            {scored.map((t, i) => (
              <details key={t.id} open={i === 0} className="fold border-t border-line">
                <summary>
                  <h2 className="flex-1 text-xl">{t.label}</h2>
                  <Score score={t.score} band={t.band} />
                </summary>
                <div className="grid gap-4 pb-7 pt-1">
                  <p className="text-soft">
                    {t.complaints} of {t.mentions} guests who mentioned it complained. <Change value={t.change} />
                  </p>
                  {t.evidence.slice(0, 2).map((e) => (
                    <blockquote key={e.key} className="leading-relaxed">
                      <MarkedText text={excerpt(e.text, e.quote, 220)} topics={[{ quote: e.quote, kind: t.band === "good" ? "praise" : "complaint" }]} />
                    </blockquote>
                  ))}
                  {t.band !== "good" && <p><b>Try this:</b> {FIRST_STEP[t.id]}</p>}
                  {learnFrom && weakest?.id === t.id && (
                    <p>
                      <Link href={`/app/outlets/${learnFrom.id}?days=${days}`} className="link">{learnFrom.name}</Link> scores {learnFrom.score} here. Ask them what they do.
                    </p>
                  )}
                  <Link href={`/app/reviews?view=all&outlet=${outlet.id}&topic=${t.id}&days=${days}`} className="btn btn-line justify-self-start">Read all {t.mentions}</Link>
                </div>
              </details>
            ))}
            <details className="fold border-t border-line">
              <summary><h2 className="flex-1 text-xl">Stars over time</h2></summary>
              <div className="pb-7 pt-2"><TrendChart points={data.trend} /></div>
            </details>
          </div>
          {few.length > 0 && <p className="mt-4 text-sm text-soft">Too few reviews to score {few.join(", ")}.</p>}
        </>
      )}
    </div>
  );
}
