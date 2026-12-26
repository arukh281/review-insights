"use client";

import { useState, useTransition } from "react";

export type Result = { ok: boolean; message: string };

/** Runs a server action and keeps what it said. Typed text stays where it is. */
export function useAction() {
  const [busy, start] = useTransition();
  const [note, setNote] = useState<Result | null>(null);
  const run = (action: () => Promise<Result>, after?: (result: Result) => void) =>
    start(async () => {
      setNote(null);
      try {
        const result = await action();
        setNote(result);
        if (result.ok) after?.(result);
      } catch {
        setNote({ ok: false, message: "That did not work. Check your connection and try again." });
      }
    });
  return { busy, run, note, setNote };
}

export function Note({ note }: { note: Result | null }) {
  return (
    <p role="status" className={note ? `mt-2 font-bold ${note.ok ? "text-good" : "text-fix"}` : ""}>
      {note?.message}
    </p>
  );
}

/** A button that asks once more before doing something that cannot be undone. */
export function ConfirmButton({ label, warning, yes, busy, onYes }: { label: string; warning: string; yes: string; busy: boolean; onYes: () => void }) {
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <button type="button" className="btn btn-red" disabled={busy} onClick={() => setAsking(true)}>
        {label}
      </button>
    );
  }
  return (
    <div className="basis-full">
      <p className="mb-2 max-w-[55ch]">{warning}</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn btn-red" disabled={busy} autoFocus onClick={() => { setAsking(false); onYes(); }}>
          {yes}
        </button>
        <button type="button" className="btn btn-line" onClick={() => setAsking(false)}>Cancel</button>
      </div>
    </div>
  );
}
