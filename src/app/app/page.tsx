import Link from "next/link";
import { BandChip, BrandTabs, Change, Empty, MarkedText, PageHead, RangeTabs, Stars } from "@/components/ui";
import { TrendChart } from "@/components/TrendChart";
import { FIRST_STEP, getOverview, parseDays, type Evidence, type Fix, type TopicScore } from "@/lib/insights";
import { prisma } from "@/lib/prisma";
import { countReviews, findReviews } from "@/lib/reviewStore";
import { getWorkspace } from "@/lib/workspace";
import { Notices } from "./Notices";

type Search = Promise<Record<string, string | undefined>>;
const place = (f: { brandName: string; outletName: string }) => `${f.brandName}, ${f.outletName}`;

function Quote({ e, kind }: { e: Evidence; kind: "complaint" | "praise" }) {
  return (
    <blockquote className="leading-relaxed">
      <p className="line-clamp-4"><MarkedText text={e.text} topics={[{ quote: e.quote, kind }]} /></p>
      <footer className="mt-1.5"><Stars value={e.rating} size={14} /></footer>
    </blockquote>
  );
}

function TopFix({ fix, days }: { fix: Fix; days: number }) {
  return (
    <section aria-labelledby="top-fix" className="overflow-hidden rounded-[18px] bg-yellow">
      <div className="grid gap-x-10 gap-y-7 p-6 sm:p-8 lg:grid-cols-[1fr_1.05fr]">
        <div>
          <p className="font-bold">Fix this first</p>
          <h2 id="top-fix" className="mt-1 text-[clamp(2.4rem,1.6rem+3.4vw,4.2rem)] font-black leading-[0.98] tracking-[-0.045em]">{fix.label}</h2>
          <p className="mt-2 text-lg font-bold">{place(fix)}</p>
          <dl className="mt-6 flex flex-wrap gap-x-8 gap-y-3">
            <div><dt className="text-sm">Score</dt><dd className="text-3xl font-black tabular-nums">{fix.score}<span className="text-base font-bold"> / 100</span></dd></div>
            {fix.change !== null && Math.abs(fix.change) >= 1 && (
              <div><dt className="text-sm">On the {days} days before</dt><dd className="text-3xl font-black tabular-nums">{fix.change > 0 ? "+" : "−"}{Math.abs(fix.change)}</dd></div>
            )}
            <div><dt className="text-sm">Complaints</dt><dd className="text-3xl font-black tabular-nums">{fix.complaints}<span className="text-base font-bold"> of {fix.mentions}</span></dd></div>
          </dl>
          <p className="mt-6 max-w-[42ch]"><b>A first step:</b> {FIRST_STEP[fix.id]}</p>
          <Link href={`/app/reviews?view=all&outlet=${fix.outletId}&topic=${fix.id}&days=${days}`} className="btn btn-ink mt-6">Read what guests said</Link>
        </div>
        {fix.evidence.length > 0 && (
          <div className="grid content-start gap-5 rounded-[12px] bg-white p-5 sm:p-6">
            {fix.evidence.slice(0, 3).map((e) => <Quote key={e.key} e={e} kind="complaint" />)}
          </div>
        )}
      </div>
    </section>
  );
}

const TopicRow = ({ t }: { t: TopicScore }) => (
  <li className="grid grid-cols-[1fr_auto_auto] items-center gap-4 border-t border-line py-3 first:border-t-0">
    <span className="font-bold">{t.label}</span>
    <Change value={t.change} />
    <span className="flex w-36 items-center justify-end gap-3">
      <BandChip band={t.band} />
      <b className="w-8 text-right text-lg tabular-nums">{t.band === "none" ? "" : t.score}</b>
    </span>
  </li>
);

export default async function Home({ searchParams }: { searchParams: Search }) {
  const sp = await searchParams;
  const { user, brands, outlets } = await getWorkspace();
  if (brands.length === 0) {
    return (
      <>
        <PageHead title="Welcome to GuestWhat">Bring in your reviews and this page will show what to fix first.</PageHead>
        <Empty title="Add your first brand">
          <p>Connect Google to bring in your outlets and reviews, or add them yourself.</p>
          <Link href="/app/settings" className="btn btn-ink mt-6">Open settings</Link>
        </Empty>
      </>
    );
  }
  const days = parseDays(sp.days);
  const brandId = brands.some((b) => b.id === sp.brand) ? sp.brand : undefined;
  const outletIds = outlets.filter((o) => !brandId || o.brandId === brandId).map((o) => o.id);
  const [data, held, waiting, notices] = await Promise.all([
    getOverview(user.id, outlets, { days, brandId }),
    findReviews({ ownerId: user.id, outletIds, both: { replyState: "held" } }, { skip: 0, take: 50 }),
    countReviews({ ownerId: user.id, outletIds, both: { replyState: { in: ["draft", "held"] } } }),
    prisma.alert.findMany({
      where: { ownerId: user.id, readAt: null, kind: { not: "serious" } },
      select: { id: true, title: true, body: true, href: true }, orderBy: { createdAt: "desc" }, take: 3,
    }),
  ]);
  const { totals, fixes } = data;
  const current = { days: sp.days, brand: brandId };
  const averageChange = totals.average !== null && totals.averageBefore !== null ? totals.average - totals.averageBefore : null;

  return (
    <>
      <PageHead title="What needs you now" side={<RangeTabs path="/app" current={current} days={days} />} />
      <div className="-mt-3 mb-6"><BrandTabs path="/app" current={current} brands={brands} brandId={brandId} /></div>

      <Notices items={notices} />
      {held.length > 0 && (
        <Link href="/app/reviews?view=held" className="mb-5 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-[14px] bg-fix px-5 py-4 text-white hover:bg-[#a92312]">
          <b className="text-lg">{held.length} serious {held.length === 1 ? "review is" : "reviews are"} waiting for you</b>
          <span className="flex-1">{[...new Set(held.flatMap((h) => h.serious.slice(0, 1)))].slice(0, 3).join(" · ")}</span>
          <span className="font-bold underline underline-offset-4">Read them</span>
        </Link>
      )}

      {totals.reviews === 0 ? (
        <Empty title="No reviews in this time">Try a longer time range, or check the connection in Settings.</Empty>
      ) : (
        <>
          {fixes[0] ? (
            <TopFix fix={fixes[0]} days={days} />
          ) : (
            <section className="rounded-[18px] bg-yellow p-8">
              <h2 className="text-3xl font-black">Nothing needs fixing right now</h2>
              <p className="mt-2">Every topic with enough reviews is working well.</p>
            </section>
          )}

          <dl className="my-9 grid grid-cols-2 gap-x-6 gap-y-6 border-y border-line py-6 md:grid-cols-4">
            {[
              { label: "Reviews", value: totals.reviews.toLocaleString("en-IN"), note: `in ${days} days` },
              { label: "Average", value: totals.average!.toFixed(1), note: averageChange === null ? "stars" : Math.abs(averageChange) < 0.05 ? "same as before" : `${averageChange > 0 ? "up" : "down"} ${Math.abs(averageChange).toFixed(1)} stars` },
              { label: "Happy guests", value: `${Math.round((totals.happy / totals.reviews) * 100)}%`, note: "gave 4 or 5 stars" },
              { label: "Replies ready", value: String(waiting), note: waiting ? "drafted, not sent" : "all answered", href: "/app/reviews?view=todo" },
            ].map((s) => (
              <div key={s.label}>
                <dt className="text-sm text-soft">{s.label}</dt>
                <dd className="mt-0.5 text-3xl font-black tabular-nums">{s.href ? <Link href={s.href} className="link">{s.value}</Link> : s.value}</dd>
                <dd className="text-sm text-soft">{s.note}</dd>
              </div>
            ))}
          </dl>

          <div className="grid gap-x-12 gap-y-10 lg:grid-cols-2">
            <section>
              <h2 className="h-section mb-3">Next in line</h2>
              {fixes.length < 2 ? (
                <p className="text-soft">Nothing else needs attention.</p>
              ) : (
                <ol>
                  {fixes.slice(1, 6).map((f) => (
                    <li key={f.outletId + f.id} className="border-t border-line first:border-t-0">
                      <Link href={`/app/outlets/${f.outletId}?days=${days}`} className="grid grid-cols-[1fr_auto] items-center gap-4 py-3.5 hover:bg-wash">
                        <span>
                          <b className="block">{f.label}</b>
                          <span className="text-sm text-soft">{place(f)}, {f.complaints} {f.complaints === 1 ? "complaint" : "complaints"}</span>
                        </span>
                        <span className="flex items-center gap-3"><BandChip band={f.band} /><b className="w-8 text-right text-lg tabular-nums">{f.score}</b></span>
                      </Link>
                    </li>
                  ))}
                </ol>
              )}
            </section>
            <section>
              <h2 className="h-section mb-3">Average stars</h2>
              <TrendChart points={data.trend} />
            </section>
            <section>
              <h2 className="h-section mb-3">Every topic</h2>
              <ul>{data.topics.map((t) => <TopicRow key={t.id} t={t} />)}</ul>
            </section>
            <section>
              <h2 className="h-section mb-3">What guests love</h2>
              {data.wins.length === 0 ? (
                <p className="text-soft">Too few reviews to say yet.</p>
              ) : (
                <ul className="grid gap-5">
                  {data.wins.filter((w) => w.evidence.length > 0).slice(0, 3).map((w) => (
                    <li key={w.outletId + w.id}>
                      <p className="mb-1.5"><b>{w.label}</b> <span className="text-soft">at {place(w)}, {w.score}</span></p>
                      <Quote e={w.evidence[0]} kind="praise" />
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </>
      )}
    </>
  );
}
