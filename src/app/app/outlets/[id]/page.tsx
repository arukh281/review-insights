import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BandChip, Change, Empty, MarkedText, PageHead, RangeTabs, Stars } from "@/components/ui";
import { TrendChart } from "@/components/TrendChart";
import { shortDate } from "@/lib/dates";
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

  return (
    <>
      <Link href={`/app/outlets?days=${days}`} className="link mb-3 inline-flex min-h-11 items-center">All outlets</Link>
      <PageHead title={outlet.name} side={<RangeTabs path={`/app/outlets/${outlet.id}`} current={{ days: sp.days }} days={days} />}>
        {outlet.brandName}
      </PageHead>

      {totals.reviews === 0 ? (
        <Empty title="No reviews in this time">Try a longer time range.</Empty>
      ) : (
        <>
          <dl className="mb-9 grid grid-cols-2 gap-x-6 gap-y-6 border-y border-line py-6 md:grid-cols-4">
            <div>
              <dt className="text-sm text-soft">Score</dt>
              <dd className="text-3xl font-black tabular-nums">{totals.band === "none" ? "–" : totals.score}<span className="text-base font-bold"> / 100</span></dd>
              <dd>{totals.band === "none" ? <span className="text-sm text-soft">Too few reviews</span> : <Change value={totals.change} />}</dd>
            </div>
            <div>
              <dt className="text-sm text-soft">Reviews</dt>
              <dd className="text-3xl font-black tabular-nums">{totals.reviews.toLocaleString("en-IN")}</dd>
              <dd className="text-sm text-soft">in {days} days</dd>
            </div>
            <div>
              <dt className="text-sm text-soft">Average</dt>
              <dd className="text-3xl font-black tabular-nums">{totals.average?.toFixed(1)}</dd>
              <dd className="text-sm text-soft">stars</dd>
            </div>
            <div>
              <dt className="text-sm text-soft">Happy guests</dt>
              <dd className="text-3xl font-black tabular-nums">{Math.round((totals.happy / totals.reviews) * 100)}%</dd>
              <dd className="text-sm text-soft">gave 4 or 5 stars</dd>
            </div>
          </dl>

          {learnFrom && weakest && (
            <p className="mb-9 rounded-[14px] bg-yellow px-5 py-4 text-lg font-bold">
              <Link href={`/app/outlets/${learnFrom.id}?days=${days}`} className="underline underline-offset-4">{learnFrom.name}</Link>{" "}
              scores {learnFrom.score} on {weakest.label.toLowerCase()}. Ask them what they do.
            </p>
          )}

          <div className="grid gap-x-12 gap-y-10 lg:grid-cols-[1.15fr_1fr] lg:items-start">
            <section>
              <h2 className="h-section mb-2">Every topic, most urgent first</h2>
              <ul>
                {topics.map((t) => (
                  <li key={t.id} className="border-t border-line py-5">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <h3 className="mr-auto text-xl">{t.label}</h3>
                      <Change value={t.change} />
                      <BandChip band={t.band} />
                      {t.band !== "none" && <b className="w-8 text-right text-xl tabular-nums">{t.score}</b>}
                    </div>
                    <p className="text-sm text-soft">
                      {t.mentions === 0
                        ? "No mentions"
                        : `${t.complaints} ${t.complaints === 1 ? "complaint" : "complaints"} of ${t.mentions} ${t.mentions === 1 ? "mention" : "mentions"}`}
                    </p>
                    {t.evidence.slice(0, 2).map((e) => (
                      <blockquote key={e.key} className="mt-3 leading-relaxed">
                        <p><MarkedText text={excerpt(e.text, e.quote, 220)} topics={[{ quote: e.quote, kind: t.band === "good" ? "praise" : "complaint" }]} /></p>
                        <footer className="mt-1 flex items-center gap-2 text-sm text-soft"><Stars value={e.rating} size={14} />{shortDate(e.time)}</footer>
                      </blockquote>
                    ))}
                    {(t.band === "fix" || t.band === "watch") && <p className="mt-3"><b>A first step:</b> {FIRST_STEP[t.id]}</p>}
                    {t.mentions > 0 && (
                      <Link href={`/app/reviews?outlet=${outlet.id}&topic=${t.id}&days=${days}`} className="link mt-1 inline-flex min-h-11 items-center">
                        Read the {t.label.toLowerCase()} reviews
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            </section>
            <section className="lg:sticky lg:top-6">
              <h2 className="h-section mb-3">Average stars</h2>
              <TrendChart points={data.trend} />
            </section>
          </div>
        </>
      )}
    </>
  );
}
