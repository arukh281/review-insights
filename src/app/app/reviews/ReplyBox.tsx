"use client";

import { useId, useState, useTransition } from "react";
import { approveReply, redraftReply, saveDraft, skipReply, type ActionResult } from "@/app/actions/reviews";
import type { ReplyState, ReviewSource } from "@/lib/reviewStore";
import { useAnnounce } from "./Announce";

type Props = {
  reviewKey: string;
  source: ReviewSource;
  state: ReplyState;
  draft: string;
  posted: string;
  postedOn: string | null;
  who: string;
};
type Job = "post" | "save" | "write" | "skip";

export function ReplyBox({ reviewKey, source, state, draft, posted, postedOn, who }: Props) {
  const id = useId();
  const announce = useAnnounce();
  const [text, setText] = useState(draft);
  const [note, setNote] = useState<{ ok: boolean; message: string } | null>(null);
  const [job, setJob] = useState<Job | null>(null);
  const [busy, start] = useTransition();

  function run(next: Job, action: () => Promise<ActionResult>) {
    setJob(next);
    setNote(null);
    start(async () => {
      try {
        const result = await action();
        if (result.ok && result.text !== undefined) setText(result.text);
        setNote(result);
        /* A posted or skipped review can leave the list, so say it where it will stay. */
        if (result.ok && (next === "post" || next === "skip")) announce(result.message);
      } catch {
        setNote({ ok: false, message: "That did not work. Check your connection and try again." });
      }
    });
  }

  const status = (
    <p role="status" className={`text-sm font-bold ${note && !note.ok ? "text-fix" : ""} ${note ? "mt-2" : ""}`}>
      {note?.message}
    </p>
  );

  if (state === "posted") {
    return (
      <div className="border-l-4 border-line pl-4">
        <p className="text-sm font-bold text-soft">
          {source === "google" ? "Your reply" : "Answered"}
          {postedOn ? `, ${postedOn}` : ""}
        </p>
        <p className="mt-1 whitespace-pre-line break-words">{posted}</p>
        {status}
      </div>
    );
  }

  if (state === "none" || state === "skipped") {
    return (
      <div>
        <div className="flex flex-wrap items-center gap-3">
          {state === "skipped" && <p className="font-bold text-soft">No reply needed</p>}
          <button type="button" className="btn btn-line" disabled={busy} onClick={() => run("write", () => redraftReply(reviewKey))}>
            {busy ? "Writing..." : "Write a draft"}
          </button>
        </div>
        {status}
      </div>
    );
  }

  const changed = text.trim() !== draft.trim();
  return (
    <div>
      <label htmlFor={id} className="label">
        Your reply<span className="sr-only"> to {who}</span>
      </label>
      {state === "held" && (
        <p id={`${id}-held`} className="mb-2 rounded-[10px] bg-fix-wash px-3 py-2 text-sm font-bold text-fix">
          This reply is held until you read it. It will not be sent on its own.
        </p>
      )}
      <textarea
        id={id}
        aria-describedby={state === "held" ? `${id}-held` : undefined}
        className="field block min-h-28 [field-sizing:content]"
        maxLength={4000}
        value={text}
        readOnly={busy}
        onChange={(e) => {
          setText(e.target.value);
          setNote(null);
        }}
      />
      <div className="mt-3 flex flex-wrap gap-2 [&>.btn]:px-3.5">
        <button type="button" className="btn btn-ink" disabled={busy} onClick={() => run("post", () => approveReply(reviewKey, text))}>
          {busy && job === "post" ? "Sending..." : source === "google" ? "Post on Google" : "Mark as answered"}
        </button>
        {changed && (
          <button type="button" className="btn btn-line" disabled={busy} onClick={() => run("save", () => saveDraft(reviewKey, text))}>
            {busy && job === "save" ? "Saving..." : "Save draft"}
          </button>
        )}
        <button type="button" className="btn btn-line" disabled={busy} onClick={() => run("write", () => redraftReply(reviewKey))}>
          {busy && job === "write" ? "Writing..." : "Write a new draft"}
        </button>
        <button type="button" className="btn btn-line" disabled={busy} onClick={() => run("skip", () => skipReply(reviewKey))}>
          No reply needed
        </button>
      </div>
      {status}
    </div>
  );
}
