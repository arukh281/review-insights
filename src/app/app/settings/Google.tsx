"use client";

import { useRef, useState, useTransition } from "react";
import { disconnectGoogle, moveListing, syncNow } from "@/app/actions/settings";
import { ConfirmButton, Note, useAction, type Result } from "./shared";

type OutletOption = { id: string; label: string };
type Listing = { id: string; title: string; address: string | null; outletId: string | null };

function ListingRow({ listing, outlets }: { listing: Listing; outlets: OutletOption[] }) {
  const { busy, run, note } = useAction();
  const [picked, setPicked] = useState(listing.outletId ?? "");
  return (
    <li className="border-t border-line py-3">
      <label className="label" htmlFor={`listing-${listing.id}`}>{listing.title}</label>
      {listing.address && <p className="mb-1.5 text-sm text-soft">{listing.address}</p>}
      <select
        id={`listing-${listing.id}`}
        className="field"
        value={picked}
        disabled={busy}
        onChange={(e) => {
          const next = e.target.value;
          const was = picked;
          setPicked(next);
          run(async () => {
            const result = await moveListing(listing.id, next);
            if (!result.ok) setPicked(was);
            return result;
          });
        }}
      >
        {!listing.outletId && <option value="">Choose an outlet</option>}
        {outlets.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
      </select>
      <Note note={note} />
    </li>
  );
}

export function GoogleConnected({ email, updated, error, listings, outlets }: { email: string | null; updated: string | null; error: string | null; listings: Listing[]; outlets: OutletOption[] }) {
  const [syncing, startSync] = useTransition();
  const [progress, setProgress] = useState<Result | null>(null);
  const [stopping, setStopping] = useState(false);
  const stop = useRef(false);
  const off = useAction();

  const sync = () => {
    stop.current = false;
    setStopping(false);
    setProgress({ ok: true, message: "Bringing in reviews. Keep this page open." });
    startSync(async () => {
      try {
        for (let round = 1; round <= 40; round++) {
          const result = await syncNow();
          if (!result.ok) return setProgress(result);
          if (!result.more) return setProgress({ ok: true, message: `Done. ${result.message}` });
          if (stop.current) return setProgress({ ok: true, message: `Stopped. ${result.message}` });
          if (round === 40) return setProgress({ ok: true, message: `There is more to bring in. Press the button again. ${result.message}` });
          setProgress({ ok: true, message: `Still working. ${result.message}` });
        }
      } catch {
        setProgress({ ok: false, message: "The update stopped. Check your connection and try again." });
      }
    });
  };

  return (
    <>
      <p>Connected{email ? <> as <b className="break-all">{email}</b></> : ""}.</p>
      <p className="text-soft">{updated ? `Last updated ${updated}.` : "No reviews brought in yet."}</p>
      {error && <p className="mt-1 text-fix">Last problem: {error}</p>}
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" className="btn btn-ink" disabled={syncing || off.busy} onClick={sync}>
          {syncing ? "Bringing in reviews…" : "Bring in new reviews"}
        </button>
        {syncing && (
          <button type="button" className="btn btn-line" disabled={stopping} onClick={() => { stop.current = true; setStopping(true); }}>
            {stopping ? "Stopping after this step" : "Stop"}
          </button>
        )}
        <ConfirmButton
          label="Disconnect"
          warning="Reviews from Google will be removed from this app, not from Google."
          yes="Yes, disconnect"
          busy={syncing || off.busy}
          onYes={() => off.run(disconnectGoogle)}
        />
      </div>
      <Note note={progress} />
      <Note note={off.note} />

      {listings.length > 0 && (
        <details className="mt-6 border-t border-line">
          <summary className="flex min-h-14 items-center justify-between gap-4 font-bold">
            {listings.length} Google {listings.length === 1 ? "listing" : "listings"}
            <span className="underline underline-offset-4">Change outlets</span>
          </summary>
          <p className="mb-2 text-soft">Each listing belongs to one outlet. Its reviews move with it.</p>
          <ul>{listings.map((l) => <ListingRow key={l.id} listing={l} outlets={outlets} />)}</ul>
        </details>
      )}
    </>
  );
}
