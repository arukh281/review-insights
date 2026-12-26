"use client";

import { useState, useTransition } from "react";
import { removeGuest, showPhone } from "@/app/actions/settings";
import { useAnnounce } from "../reviews/Announce";

export function GuestActions({ id, who }: { id: string; who: string }) {
  const announce = useAnnounce();
  const [phone, setPhone] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState("");
  const [busy, start] = useTransition();

  function run(job: () => Promise<void>) {
    setError("");
    start(async () => {
      try {
        await job();
      } catch {
        setError("That did not work. Check your connection and try again.");
      }
    });
  }
  const show = () =>
    run(async () => {
      const number = await showPhone(id);
      if (number) setPhone(number);
      else setError("This number was not found.");
    });
  const remove = () =>
    run(async () => {
      const result = await removeGuest(id);
      if (result.ok) announce(result.message);
      else setError(result.message);
    });

  return (
    <div className="mt-4">
      {asking ? (
        <div className="rounded-[12px] bg-fix-wash p-4" role="group" aria-label={`Delete ${who}`}>
          <p className="font-bold text-fix">Delete {who}?</p>
          <p className="mt-1 text-sm">Their number, name and written words go for good. The star ratings stay without a name.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className="btn btn-red" disabled={busy} onClick={remove}>
              {busy ? "Deleting..." : "Yes, delete"}
            </button>
            <button type="button" className="btn btn-line" disabled={busy} autoFocus onClick={() => setAsking(false)}>
              Keep guest
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          {phone ? (
            <a href={`tel:${phone.replace(/\s/g, "")}`} className="btn btn-ink tabular-nums">Call {phone}</a>
          ) : (
            <button type="button" className="btn btn-line" disabled={busy} onClick={show}>
              {busy ? "Loading..." : "Show number"}
            </button>
          )}
          <button type="button" className="min-h-11 px-3 font-bold text-fix underline underline-offset-4" disabled={busy} onClick={() => setAsking(true)}>
            Delete
          </button>
        </div>
      )}
      <p role="status" className={`text-sm font-bold text-fix ${error ? "mt-2" : ""}`}>{error}</p>
    </div>
  );
}
