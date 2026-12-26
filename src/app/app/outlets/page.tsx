import type { Metadata } from "next";
import Link from "next/link";
import { BrandTabs, Change, Empty, PageHead, RangeTabs, bandWash } from "@/components/ui";
import { BAND_LABEL, type Band } from "@/lib/insightLabels";
import { getOverview, parseDays, type OutletSummary, type TopicScore } from "@/lib/insights";
import { TOPICS } from "@/lib/topics";
import { getWorkspace } from "@/lib/workspace";

export const metadata: Metadata = { title: "Outlets" };

type Search = Promise<Record<string, string | undefined>>;

function Score({ score, band, className = "" }: { score: number | null; band: Band; className?: string }) {
  if (band === "none") {
    return (
      <span className={`inline-flex items-center justify-center text-soft ${className}`} title={BAND_LABEL.none}>
        <span aria-hidden>–</span>
        <span className="sr-only">{BAND_LABEL.none}</span>
      </span>
    );
  }
  return (
    <span className={`inline-flex items-center justify-center rounded-[8px] font-extrabold tabular-nums ${bandWash[band]} ${className}`} title={BAND_LABEL[band]}>
      {score}
      <span className="sr-only">, {BAND_LABEL[band]}</span>
    </span>
  );
}

const Key = () => (
  <div className="mb-5 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
    <span className="text-soft">Scores are out of 100.</span>
    {(
      [
        ["fix", "0 to 39, fix now"],
        ["watch", "40 to 69, watch"],
        ["good", "70 and over, working well"],
      ] as const
    ).map(([band, text]) => (
      <span key={band} className={`chip ${bandWash[band]}`}>{text}</span>
    ))}
    <span className="text-soft">A dash means under 3 mentions, so it is not scored.</span>
  </div>
);

const average = (o: OutletSummary) => (o.average === null ? "–" : o.average.toFixed(1));
const topic = (o: OutletSummary, id: string) => o.topics.find((t) => t.id === id) as TopicScore;

export default async function Outlets({ searchParams }: { searchParams: Search }) {
  const sp = await searchParams;
  const { user, brands, outlets } = await getWorkspace();
  const days = parseDays(sp.days);
  const brandId = brands.some((b) => b.id === sp.brand) ? sp.brand : undefined;
  const data = await getOverview(user.id, outlets, { days, brandId });
  const current = { days: sp.days, brand: brandId };
  const href = (id: string) => `/app/outlets/${id}?days=${days}`;

  return (
    <>
      <PageHead title="Compare outlets" side={<RangeTabs path="/app/outlets" current={current} days={days} />}>
        The weakest outlet is first.
      </PageHead>
      <div className="-mt-3 mb-5"><BrandTabs path="/app/outlets" current={current} brands={brands} brandId={brandId} /></div>

      {data.outlets.length === 0 ? (
        <Empty title="No outlets yet">
          <Link href="/app/settings#brands" className="btn btn-ink mt-4">Add your outlets</Link>
        </Empty>
      ) : (
        <>
          <Key />

          <table className="hidden w-full border-collapse text-left xl:table">
            <caption className="sr-only">Outlet scores by topic for the last {days} days</caption>
            <thead>
              <tr className="border-b-2 border-ink text-sm">
                <th scope="col" className="py-2 pr-3 align-bottom">Outlet</th>
                <th scope="col" className="px-2 py-2 text-right align-bottom">Reviews</th>
                <th scope="col" className="px-2 py-2 text-right align-bottom">Average</th>
                <th scope="col" className="px-3 py-2 align-bottom">Score</th>
                {TOPICS.map((t) => (
                  <th key={t.id} scope="col" className="px-0.5 py-2 text-center align-bottom text-[0.8125rem]">{t.label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.outlets.map((o) => (
                <tr key={o.outletId} className="border-b border-line">
                  <th scope="row" className="py-2 pr-3 font-normal">
                    <Link href={href(o.outletId)} className="flex min-h-12 flex-col justify-center">
                      <span className="link self-start">{o.outletName}</span>
                      <span className="text-sm text-soft">{o.brandName}</span>
                    </Link>
                  </th>
                  <td className="px-2 text-right tabular-nums">{o.reviews}</td>
                  <td className="px-2 text-right tabular-nums">{average(o)}</td>
                  <td className="px-3">
                    <span className="flex items-center gap-2">
                      <Score score={o.score} band={o.band} className="h-9 w-11" />
                      <span className="w-20 whitespace-nowrap"><Change value={o.change} /></span>
                    </span>
                  </td>
                  {TOPICS.map((t) => (
                    <td key={t.id} className="px-0.5 text-center">
                      <Score score={topic(o, t.id).score} band={topic(o, t.id).band} className="h-11 w-full" />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>

          <ul className="grid gap-4 md:grid-cols-2 xl:hidden">
            {data.outlets.map((o) => (
              <li key={o.outletId}>
                <Link href={href(o.outletId)} className="card block p-4 hover:border-ink">
                  <span className="flex items-start justify-between gap-3">
                    <span>
                      <b className="link text-lg">{o.outletName}</b>
                      <span className="block text-sm text-soft">{o.brandName}</span>
                    </span>
                    <span className="flex flex-col items-end">
                      <Score score={o.score} band={o.band} className="h-10 w-14 text-xl" />
                      <Change value={o.change} />
                    </span>
                  </span>
                  <span className="mt-1 block text-sm text-soft">
                    {o.reviews} {o.reviews === 1 ? "review" : "reviews"}
                    {o.average !== null && `, ${o.average.toFixed(1)} stars on average`}
                  </span>
                  <span className="mt-3 grid grid-cols-3 gap-1.5">
                    {TOPICS.map((t) => {
                      const s = topic(o, t.id);
                      return (
                        <span key={t.id} className={`rounded-[8px] px-2 py-1.5 ${bandWash[s.band]}`} title={BAND_LABEL[s.band]}>
                          <span className="block text-xs font-bold">{t.label}</span>
                          <b className="text-lg tabular-nums">
                            {s.band === "none" ? <span aria-hidden>–</span> : s.score}
                            <span className="sr-only">, {BAND_LABEL[s.band]}</span>
                          </b>
                        </span>
                      );
                    })}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
