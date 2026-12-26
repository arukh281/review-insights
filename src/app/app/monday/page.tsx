import type { Metadata } from "next";
import Link from "next/link";
import { BandChip, Change, Empty, MarkedText } from "@/components/ui";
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

function compare(now: number | null, before: number | null) {
  if (now === null || before === null) return "stars";
  const d = now - before;
  return Math.abs(d) < 0.05 ? "same as the week before" : `${d > 0 ? "up" : "down"} ${Math.abs(d).toFixed(1)} on the week before`;
}

function Fix({ item }: { item: WeeklyItem }) {
  const e = item.evidence;
  return (
    <li className="break-inside-avoid border-t border-line py-4 print:py-2">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h3 className="text-xl print:text-[12.5pt]">{item.label}</h3>
        <Link href={`/app/outlets/${item.outletId}`} className="mr-auto text-soft">{item.brandName}, {item.outletName}</Link>
        <Change value={item.change} />
        <BandChip band={item.band} />
        <b className="text-xl tabular-nums print:text-[12.5pt]">{item.score}</b>
      </div>
      {e && (
        <blockquote className="mt-2 leading-relaxed print:mt-1 print:leading-snug">
          <MarkedText text={excerpt(e.text, e.quote, 150)} topics={[{ quote: e.quote, kind: "complaint" }]} />
        </blockquote>
      )}
      <p className="mt-2 print:mt-1"><b>A first step:</b> {FIRST_STEP[item.topic]}</p>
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
    <nav aria-label="Other weeks" className="no-print mt-10 border-t border-line pt-5">
      <h2 className="h-section mb-2">Other weeks</h2>
      <ul className="flex flex-wrap gap-2">
        {earlier.map((w) => (
          <li key={w}><Link href={`/app/monday?week=${w}`} className="btn btn-line">{weekName(w)}</Link></li>
        ))}
      </ul>
    </nav>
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
    <div className="mx-auto max-w-[820px] print:max-w-none">
      <style>{PRINT_CSS}</style>
      <header className="mb-5 flex flex-wrap items-end justify-between gap-4 print:mb-3">
        <div>
          <h1 className="h-page print:text-[18pt]">Monday page</h1>
          <p className="text-soft">{shortDate(fromDayKey(page.from))} to {shortDate(fromDayKey(page.to))}</p>
        </div>
        <PrintButton />
      </header>

      <p className="max-w-[38ch] text-[clamp(1.4rem,1.1rem+1.4vw,2rem)] font-extrabold leading-tight tracking-[-0.02em] print:max-w-none print:text-[15pt]">
        {page.intro}
      </p>

      <dl className="my-6 grid grid-cols-2 gap-4 border-y border-line py-4 sm:grid-cols-4 print:my-3 print:py-2">
        {[
          { label: "Reviews", value: page.week.reviews.toLocaleString("en-IN"), note: "this week" },
          { label: "Average", value: stars(page.week.average), note: compare(page.week.average, page.week.averageBefore) },
          { label: "Happy guests", value: String(page.week.happy), note: "gave 4 or 5 stars" },
          { label: "Unhappy guests", value: String(page.week.unhappy), note: "gave 1 or 2 stars" },
        ].map((s) => (
          <div key={s.label}>
            <dt className="text-sm text-soft">{s.label}</dt>
            <dd className="text-3xl font-black tabular-nums print:text-[18pt]">{s.value}</dd>
            <dd className="text-sm text-soft">{s.note}</dd>
          </div>
        ))}
      </dl>

      <section>
        <h2 className="h-section">Fix first</h2>
        <p className="mb-2 text-sm text-soft print:mb-1">Based on the last 30 days.</p>
        {page.fixes.length === 0 ? (
          <p>Nothing needs fixing right now.</p>
        ) : (
          <ul>{page.fixes.map((f) => <Fix key={f.outletId + f.topic} item={f} />)}</ul>
        )}
      </section>

      <div className="mt-5 grid gap-6 border-t-2 border-ink pt-4 sm:grid-cols-2 print:mt-2 print:gap-4 print:pt-2">
        <section>
          <h2 className="h-section mb-1">Getting better</h2>
          {page.improved.length === 0 ? (
            <p className="text-soft">No clear gains yet.</p>
          ) : (
            <ul className="grid gap-1.5">
              {page.improved.map((i) => (
                <li key={i.outletId + i.topic}>
                  <b>{i.label}</b> at {i.brandName}, {i.outletName}: <Change value={i.change} />
                </li>
              ))}
            </ul>
          )}
        </section>
        <section>
          <h2 className="h-section mb-1">Best outlet</h2>
          {page.best ? (
            <p><b>{page.best.brandName}, {page.best.outletName}</b> scores {page.best.score} from {page.best.reviews} reviews in 30 days.</p>
          ) : (
            <p className="text-soft">No outlet is scoring 70 or more yet.</p>
          )}
        </section>
      </div>

      {page.brands.length > 1 && (
        <section className="mt-6 break-inside-avoid print:mt-3">
          <h2 className="h-section mb-2 print:mb-1">Brands this week</h2>
          <ul className="grid gap-3 sm:grid-cols-[repeat(auto-fit,minmax(160px,1fr))]">
            {page.brands.map((b) => (
              <li key={b.id} className="border-t border-line pt-2">
                <b className="block">{b.name}</b>
                <span className="text-2xl font-black tabular-nums print:text-[15pt]">{stars(b.average)}</span>{" "}
                <span className="text-sm text-soft">stars from {b.reviews} {b.reviews === 1 ? "review" : "reviews"}</span>
                <span className="block text-sm text-soft">{b.average === null ? "" : compare(b.average, b.averageBefore)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <p className="mt-6 border-t border-line pt-3 print:mt-3 print:pt-2">
        {page.heldReplies === 0 ? (
          "No replies are being held for you."
        ) : (
          <>
            <b className="text-fix">{page.heldReplies} serious {page.heldReplies === 1 ? "review is" : "reviews are"} waiting for your reply.</b>{" "}
            <Link href="/app/reviews?view=held" className="link no-print">Read them</Link>
          </>
        )}
      </p>
      {others}
    </div>
  );
}
