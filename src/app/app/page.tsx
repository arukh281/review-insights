import Link from "next/link";
import { Picks } from "@/components/Picks";
import { Empty, MarkedText, PageHead, Score, Stars } from "@/components/ui";
import { TrendChart } from "@/components/TrendChart";
import { getOverview, parseDays, type Fix } from "@/lib/insights";
import { prisma } from "@/lib/prisma";
import { countReviews } from "@/lib/reviewStore";
import { getWorkspace } from "@/lib/workspace";
import { Notices } from "./Notices";

type Search = Promise<Record<string, string | undefined>>;
const place = (f: { brandName: string; outletName: string }) => `${f.brandName}, ${f.outletName}`;

/** One problem, one guest's words, one thing to press. */
function TopFix({ fix, days }: { fix: Fix; days: number }) {
  const e = fix.evidence[0];
  return (
    <section aria-labelledby="top-fix" className="rounded-[18px] bg-yellow p-6 sm:p-10">
      <p className="font-bold">Fix this first</p>
      <h2 id="top-fix" className="mt-1 text-[clamp(2.6rem,1.6rem+3.8vw,4.5rem)] font-black leading-[0.98] tracking-[-0.045em]">{fix.label}</h2>
      <p className="mt-2 text-lg">{place(fix)}</p>
      {e && (
        <blockquote className="mt-7 max-w-[46ch] rounded-[12px] bg-white p-5 text-lg leading-relaxed">
          <p className="line-clamp-4"><MarkedText text={e.text} topics={[{ quote: e.quote, kind: "complaint" }]} /></p>
        </blockquote>
      )}
      <Link href={`/app/outlets/${fix.outletId}?days=${days}`} className="btn btn-ink mt-7">See {fix.complaints} complaints</Link>
    </section>
  );
}

export default async function Home({ searchParams }: { searchParams: Search }) {
  const sp = await searchParams;
  const { user, brands, outlets } = await getWorkspace();
  if (brands.length === 0) {
    return (
      <>
        <PageHead title="Welcome to GuestWhat" />
        <Empty title="Add your first brand">
          <p>Connect Google, or add your outlets yourself.</p>
          <Link href="/app/settings" className="btn btn-ink mt-6">Open settings</Link>
        </Empty>
      </>
    );
  }
  const days = parseDays(sp.days);
  const brandId = brands.some((b) => b.id === sp.brand) ? sp.brand : undefined;
  const outletIds = outlets.filter((o) => !brandId || o.brandId === brandId).map((o) => o.id);
  const [data, held, notices] = await Promise.all([
    getOverview(user.id, outlets, { days, brandId }),
    countReviews({ ownerId: user.id, outletIds, both: { replyState: "held" } }),
    /** The weekly page has its own place in the menu, so only problems are shown here. */
    prisma.alert.findMany({
      where: { ownerId: user.id, readAt: null, kind: { notIn: ["serious", "weekly"] } },
      select: { id: true, title: true, body: true, href: true }, orderBy: { createdAt: "desc" }, take: 1,
    }),
  ]);
  const { totals, fixes } = data;
  const next = fixes.slice(1, 4);
  const win = data.wins.find((w) => w.evidence.length > 0);

  return (
    <>
      <PageHead title="Home" side={<Picks days={days} brands={brands} brandId={brandId} />} />
      <Notices items={notices} />
      {held > 0 && (
        <Link href={`/app/reviews?days=365${brandId ? `&brand=${brandId}` : ""}`} className="mb-4 flex min-h-14 items-center justify-between gap-4 rounded-[14px] bg-fix px-5 py-3 font-bold text-white hover:bg-[#a92312]">
          {held} serious {held === 1 ? "review" : "reviews"} to answer
          <span className="shrink-0 underline underline-offset-4">Read</span>
        </Link>
      )}

      {totals.reviews === 0 ? (
        <Empty title="No reviews in this time">Try a longer time.</Empty>
      ) : (
        <>
          {fixes[0] ? (
            <TopFix fix={fixes[0]} days={days} />
          ) : (
            <section className="rounded-[18px] bg-yellow p-8 sm:p-10">
              <h2 className="text-3xl font-black">Nothing needs fixing right now</h2>
            </section>
          )}

          {next.length > 0 && (
            <section className="mt-10">
              <h2 className="h-section mb-2">Then these</h2>
              <ol>
                {next.map((f) => (
                  <li key={f.outletId + f.id} className="border-t border-line first:border-t-0">
                    <Link href={`/app/outlets/${f.outletId}?days=${days}`} className="flex min-h-16 items-center justify-between gap-4 py-2 hover:bg-wash">
                      <span><b className="block">{f.label}</b><span className="text-sm text-soft">{place(f)}</span></span>
                      <Score score={f.score} band={f.band} />
                    </Link>
                  </li>
                ))}
              </ol>
            </section>
          )}

          <details className="fold mt-8 border-y border-line">
            <summary className="font-bold">All the numbers</summary>
            <div className="grid gap-x-14 gap-y-10 pb-8 pt-3 lg:grid-cols-2">
              <section>
                <p className="mb-5 text-lg">
                  <b>{totals.reviews.toLocaleString("en-IN")}</b> reviews, <b>{totals.average!.toFixed(1)}</b> stars on average
                </p>
                <TrendChart points={data.trend} />
              </section>
              <section>
                <h2 className="h-section mb-2">Every topic</h2>
                <ul>
                  {data.topics.map((t) => (
                    <li key={t.id} className="flex min-h-12 items-center justify-between border-t border-line first:border-t-0">{t.label}<Score score={t.score} band={t.band} /></li>
                  ))}
                </ul>
              </section>
              {win && (
                <section>
                  <h2 className="h-section mb-2">What guests love</h2>
                  <p className="mb-2 text-soft">{win.label} at {place(win)}</p>
                  <p className="leading-relaxed"><MarkedText text={win.evidence[0].text} topics={[{ quote: win.evidence[0].quote, kind: "praise" }]} /></p>
                  <Stars value={win.evidence[0].rating} size={14} />
                </section>
              )}
            </div>
          </details>
        </>
      )}
    </>
  );
}
