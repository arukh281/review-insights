import type { Metadata } from "next";
import Link from "next/link";
import { Picks } from "@/components/Picks";
import { Empty, PageHead, Score } from "@/components/ui";
import { getOverview, parseDays, type OutletSummary } from "@/lib/insights";
import { TOPICS } from "@/lib/topics";
import { getWorkspace } from "@/lib/workspace";

export const metadata: Metadata = { title: "Outlets" };

type Search = Promise<Record<string, string | undefined>>;

/** The one thing to say about an outlet in a list. */
function headline(o: OutletSummary) {
  const low = o.topics.filter((t) => t.band === "fix" || t.band === "watch").sort((a, b) => (a.score ?? 0) - (b.score ?? 0))[0];
  if (low) return `Weak on ${low.label.toLowerCase()}`;
  return o.band === "none" ? "Too few reviews" : "Doing well";
}

export default async function Outlets({ searchParams }: { searchParams: Search }) {
  const sp = await searchParams;
  const { user, brands, outlets } = await getWorkspace();
  const days = parseDays(sp.days);
  const brandId = brands.some((b) => b.id === sp.brand) ? sp.brand : undefined;
  const data = await getOverview(user.id, outlets, { days, brandId });
  const href = (id: string) => `/app/outlets/${id}?days=${days}`;

  return (
    <>
      <PageHead title="Outlets" side={<Picks days={days} brands={brands} brandId={brandId} />}>
        Weakest first. Scores are out of 100.
      </PageHead>

      {data.outlets.length === 0 ? (
        <Empty title="No outlets yet">
          <Link href="/app/settings?s=brands" className="btn btn-ink mt-4">Add your outlets</Link>
        </Empty>
      ) : (
        <>
          <ul className="border-b border-line">
            {data.outlets.map((o) => (
              <li key={o.outletId} className="border-t border-line">
                <Link href={href(o.outletId)} className="grid min-h-[72px] grid-cols-[1fr_auto] items-center gap-x-6 py-3 hover:bg-wash sm:grid-cols-[1fr_1fr_auto]">
                  <span><b className="block text-lg leading-snug">{o.outletName}</b><span className="text-sm text-soft">{o.brandName}</span></span>
                  <span className="col-start-1 text-sm text-soft sm:col-start-2 sm:text-base">{headline(o)}</span>
                  <span className="col-start-2 row-start-1 row-end-3 text-lg sm:col-start-3 sm:row-end-2"><Score score={o.score} band={o.band} /></span>
                </Link>
              </li>
            ))}
          </ul>

          <details className="fold mt-6 min-w-0">
            <summary className="font-bold">Compare every topic</summary>
            <div className="relative overflow-x-auto pb-4" tabIndex={0} role="region" aria-label="Scores by topic">
              <table className="w-full min-w-[640px] text-left">
                <caption className="pb-3 text-left text-sm text-soft">A dash means too few reviews.</caption>
                <thead>
                  <tr className="text-sm">
                    <th scope="col" className="py-2 pr-3">Outlet</th>
                    {TOPICS.map((t) => <th key={t.id} scope="col" className="px-1 py-2 text-center">{t.label}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {data.outlets.map((o) => (
                    <tr key={o.outletId} className="border-t border-line">
                      <th scope="row" className="py-2 pr-3 font-normal"><b className="block">{o.outletName}</b><span className="text-sm text-soft">{o.brandName}</span></th>
                      {TOPICS.map((t) => {
                        const s = o.topics.find((x) => x.id === t.id);
                        return <td key={t.id} className="px-1 text-center"><Score score={s?.score ?? null} band={s?.band ?? "none"} /></td>;
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </>
      )}
    </>
  );
}
