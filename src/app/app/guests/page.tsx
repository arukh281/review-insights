import Form from "next/form";
import Link from "next/link";
import { Empty, PageHead, Stars } from "@/components/ui";
import { shortDate } from "@/lib/dates";
import { listGuests, type GuestRow } from "@/lib/guests";
import { readableText } from "@/lib/topics";
import { requireUser } from "@/lib/workspace";
import { Announce } from "../reviews/Announce";
import { GuestActions } from "./GuestActions";

type Search = Promise<Record<string, string | string[] | undefined>>;

function Guest({ g }: { g: GuestRow }) {
  const who = g.name || "Guest";
  return (
    <li className="grid gap-x-10 gap-y-5 border-t border-line py-7 lg:grid-cols-[1fr_1.4fr]">
      <div className="min-w-0">
        <h2 className="h-section break-words">{who}</h2>
        <p className="mt-1 text-soft">
          {g.brandName}, ending <span className="tabular-nums">{g.phoneLast4}</span>
        </p>
        <p className="font-bold">
          {g.visits.length} {g.visits.length === 1 ? "visit" : "visits"}
        </p>
        {g.slipping && <p className="mt-2 inline-block rounded-[8px] bg-fix px-3 py-1 font-bold text-white">Less happy than last time</p>}
        <GuestActions id={g.id} who={who} />
      </div>
      <ol className="min-w-0 border-l-2 border-line" aria-label={`Visits by ${who}, oldest first`}>
        {[...g.visits].reverse().map((v) => (
          <li key={v.key} className="relative pb-5 pl-5 last:pb-0">
            <span aria-hidden className="absolute -left-[6px] top-[7px] size-2.5 rounded-full bg-ink" />
            <p className="flex flex-wrap items-center gap-x-3">
              <Stars value={v.rating} />
              <span className="text-sm text-soft">
                <time dateTime={v.time.toISOString()}>{shortDate(v.time)}</time>
                {v.outletName && `, ${v.outletName}`}
              </span>
            </p>
            {v.text ? (
              <p className="mt-1 line-clamp-2 break-words">{readableText(v.text)}</p>
            ) : (
              <p className="mt-1 text-soft">Stars only, no words.</p>
            )}
          </li>
        ))}
      </ol>
    </li>
  );
}

export default async function Guests({ searchParams }: { searchParams: Search }) {
  const { q: raw } = await searchParams;
  const q = (Array.isArray(raw) ? raw[0] : raw)?.trim().slice(0, 80) || undefined;
  const user = await requireUser();
  const guests = await listGuests(user.id, q);

  return (
    <Announce>
      <PageHead title="Guests">
        Guests who left a number on your QR form. Google keeps one review per person. Here every visit is kept.
      </PageHead>

      {(q || guests.length > 0) && (
        <Form key={q ?? ""} action="/app/guests" role="search" className="mb-7 max-w-xl">
          <label htmlFor="guest-q" className="label">Name, last 4 digits or full number</label>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <input id="guest-q" name="q" type="search" maxLength={80} defaultValue={q ?? ""} className="field min-w-0 flex-1" />
            <button type="submit" className="btn btn-ink">Search</button>
            {q && <Link href="/app/guests" className="link inline-flex min-h-11 items-center">Clear</Link>}
          </div>
        </Form>
      )}

      {guests.length > 0 ? (
        <ul className="border-b border-line">
          {guests.map((g) => <Guest key={g.id} g={g} />)}
        </ul>
      ) : q ? (
        <Empty title="No guest matches that">
          <p>Try part of the name, the last 4 digits, or the whole number.</p>
        </Empty>
      ) : (
        <Empty title="No guests yet">
          <p>Guests appear here when someone leaves a phone number on your QR form.</p>
          <Link href="/app/settings#qr" className="btn btn-ink mt-6">Get your QR code</Link>
        </Empty>
      )}
    </Announce>
  );
}
