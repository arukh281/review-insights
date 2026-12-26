import type { Metadata } from "next";
import Link from "next/link";
import { Change, Empty, MarkedText, Score } from "@/components/ui";
import { fromDayKey, shortDate, addDays, dayKey } from "@/lib/dates";
import { FIRST_STEP } from "@/lib/insights";
import { getWeekly, listWeeks, type WeeklyItem } from "@/lib/weekly";
import { getWorkspace } from "@/lib/workspace";
import { excerpt } from "../outlets/excerpt";
import { PrintButton } from "./PrintButton";

export const metadata: Metadata = { title: "Monday page" };

/** The app frame is shared, so its spacing is removed here, only while printing this page. */
const PRINT_CSS = `@media print {
  .min-h-dvh { min-height: 0 !important; }
  main#main { padding: 0 !important; max-width: none !important; }
  body { line-height: 1.35; }
  nextjs-portal { display: none !important; }
}`;

const validDay = (s: string | undefined) =>
  s && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) && dayKey(fromDayKey(s)) === s ? s : undefined;

/** A page is named by its Monday and covers the seven days before it. */
const weekName = (monday: string) =>
  `${shortDate(addDays(fromDayKey(monday), -7))} to ${shortDate(addDays(fromDayKey(monday), -1))}`;

const stars = (n: number | null) => (n === null ? "–" : n.toFixed(1));

function Fix({ item }: { item: WeeklyItem }) {
  const e = item.evidence;
  return (
    <li className="break-inside-avoid border-t border-line py-4 print:py-2">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h3 className="text-xl print:text-[12.5pt]">{item.label}</h3>
        <Link href={`/app/outlets/${item.outletId}`} className="mr-auto text-soft">{item.brandName}, {item.outletName}</Link>
        <Score score={item.score} band={item.band} />
      </div>
      {e && (
        <blockquote className="mt-2 leading-relaxed print:mt-1 print:leading-snug">
          <MarkedText text={excerpt(e.text, e.quote, 150)} topics={[{ quote: e.quote, kind: "complaint" }]} />
        </blockquote>
      )}
      <p className="mt-2 print:mt-1"><b>Try this:</b> {FIRST_STEP[item.topic]}</p>
    </li>
  );
}

export default async function Monday({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const raw = (await searchParams).week;
  const { user } = await getWorkspace();
  const report = await getWeekly(user.id, validDay(typeof raw === "string" ? raw : undefined), !user.isDemo);
  const weeks = await listWeeks(user.id);
  const earlier = weeks.filter((w) => w !== report?.key);

  const others = earlier.length > 0 && (
    <details className="fold no-print border-y border-line">
      <summary className="font-bold">Other weeks</summary>
      <ul className="pb-4">
        {earlier.map((w) => <li key={w}><Link href={`/app/monday?week=${w}`} className="link inline-flex min-h-11 items-center">{weekName(w)}</Link></li>)}
      </ul>
    </details>
  );

  if (!report || (report.page.week.reviews === 0 && report.page.fixes.length === 0)) {
    return (
      <>
        <h1 className="h-page mb-5">Monday page</h1>
        <Empty title={report ? "No reviews to report yet" : "There is no page for that week"}>
          {report ? "Your page appears once reviews come in." : <Link href="/app/monday" className="link">See the latest week</Link>}
        </Empty>
        {others}
      </>
    );
  }

  const { page } = report;
  return (
    <div className="max-w-[760px] print:max-w-none">
      <style>{PRINT_CSS}</style>
      <header className="mb-5 flex flex-wrap items-end justify-between gap-4 print:mb-3">
        <div>
          <h1 className="h-page print:text-[18pt]">Monday</h1>
          <p className="text-soft">{shortDate(fromDayKey(page.from))} to {shortDate(fromDayKey(page.to))}</p>
        </div>
        <PrintButton />
      </header>

      <p className="max-w-[38ch] text-xl font-bold leading-snug sm:text-2xl tracking-[-0.02em] print:max-w-none print:text-[15pt]">
        {page.intro}
      </p>

      <section className="mt-9 print:mt-4">
        <h2 className="h-section mb-2">Fix first</h2>
        {page.fixes.length === 0 ? (
          <p>Nothing needs fixing right now.</p>
        ) : (
          <ul>{page.fixes.map((f) => <Fix key={f.outletId + f.topic} item={f} />)}</ul>
        )}
      </section>

      {page.improved.length > 0 && (
        <section className="mt-7 print:mt-3">
          <h2 className="h-section mb-2">Getting better</h2>
          <ul className="grid gap-1.5">
            {page.improved.map((i) => (
              <li key={i.outletId + i.topic}>{i.label} at {i.brandName}, {i.outletName}. <Change value={i.change} /></li>
            ))}
          </ul>
        </section>
      )}

      {page.heldReplies > 0 && (
        <p className="mt-7 font-bold print:mt-3">
          {page.heldReplies} serious {page.heldReplies === 1 ? "review is" : "reviews are"} waiting for a reply.{" "}
          <Link href="/app/reviews?days=365" className="link no-print">Read</Link>
        </p>
      )}

      {page.brands.length > 1 && (
        <details className="fold no-print mt-8 border-t border-line">
          <summary className="font-bold">Stars by brand</summary>
          <ul className="pb-4">
            {page.brands.map((b) => (
              <li key={b.id} className="flex min-h-12 items-center justify-between gap-4 border-t border-line first:border-t-0">
                {b.name}<span><b>{stars(b.average)}</b> <span className="text-sm text-soft">from {b.reviews}</span></span>
              </li>
            ))}
          </ul>
        </details>
      )}
      {others}
    </div>
  );
}
