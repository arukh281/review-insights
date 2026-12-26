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

function Guest({ g, open }: { g: GuestRow; open: boolean }) {
  const who = g.name || "Guest";
  return (
    <li className="border-t border-line">
      <details className="fold" open={open}>
        <summary className="py-3">
          <span className="min-w-0 flex-1">
            <b className="block break-words text-lg leading-snug">{who}</b>
            <span className="text-sm text-soft">{g.visits.length} {g.visits.length === 1 ? "visit" : "visits"} to {g.brandName}</span>
          </span>
          {g.slipping && <span className="text-sm font-bold text-fix">Less happy now</span>}
        </summary>
        <div className="pb-7 pt-1">
          <ol className="grid gap-4" aria-label={`Visits by ${who}, newest first`}>
            {g.visits.map((v) => (
              <li key={v.key}>
                <p className="break-words">{v.text ? readableText(v.text) : <span className="text-soft">Stars only, no words.</span>}</p>
                <p className="mt-1 flex flex-wrap items-center gap-x-3 text-sm text-soft">
                  <Stars value={v.rating} size={14} />
                  <span><time dateTime={v.time.toISOString()}>{shortDate(v.time)}</time>{v.outletName && `, ${v.outletName}`}</span>
                </p>
              </li>
            ))}
          </ol>
          <GuestActions id={g.id} who={who} />
        </div>
      </details>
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
      <div className="max-w-[760px]">
      <PageHead title="Guests">
        People who left a number on your QR form.
      </PageHead>

      {(q || guests.length > 0) && (
        <Form key={q ?? ""} action="/app/guests" role="search" className="mb-7 max-w-xl">
          <label htmlFor="guest-q" className="sr-only">Name or phone number</label>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <input id="guest-q" name="q" placeholder="Name or phone number" type="search" maxLength={80} defaultValue={q ?? ""} className="field min-w-0 flex-1" />
            <button type="submit" className="btn btn-ink">Search</button>
            {q && <Link href="/app/guests" className="link inline-flex min-h-11 items-center">Clear</Link>}
          </div>
        </Form>
      )}

      {guests.length > 0 ? (
        <ul className="border-b border-line">
          {guests.map((g) => <Guest key={g.id} g={g} open={guests.length === 1} />)}
        </ul>
      ) : q ? (
        <Empty title="No guest matches that">
          <p>Try part of the name, the last 4 digits, or the whole number.</p>
        </Empty>
      ) : (
        <Empty title="No guests yet">
          <p>Guests appear here when someone leaves a phone number on your QR form.</p>
          <Link href="/app/settings?s=qr" className="btn btn-ink mt-6">Get your QR code</Link>
        </Empty>
      )}
      </div>
    </Announce>
  );
}
