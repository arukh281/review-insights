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
  /** The first review in the list shows its reply, so there is one thing to do. */
  first: boolean;
};
type Job = "post" | "save" | "write" | "skip";

export function ReplyBox({ reviewKey, source, state, draft, posted, postedOn, who, first }: Props) {
  const id = useId();
  const announce = useAnnounce();
  const [text, setText] = useState(draft);
  const [note, setNote] = useState<{ ok: boolean; message: string } | null>(null);
  const [job, setJob] = useState<Job | null>(null);
  const [busy, start] = useTransition();
  const [toggled, setOpen] = useState<boolean | null>(null);
  const [editing, setEditing] = useState(false);
  const open = toggled ?? first;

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

  const quiet = "mt-2 min-h-11 font-bold underline decoration-2 underline-offset-4 decoration-yellow-deep hover:decoration-ink disabled:opacity-50";

  if (state === "none" || state === "skipped") {
    return (
      <div>
        <button type="button" className={quiet} disabled={busy} onClick={() => run("write", () => redraftReply(reviewKey))}>
          {busy ? "Writing..." : "Write a reply"}
        </button>
        {status}
      </div>
    );
  }

  if (!open) {
    return (
      <div>
        <button type="button" className={quiet} aria-expanded={false} onClick={() => setOpen(true)}>
          {state === "posted" ? "See your reply" : "Reply"}
          <span className="sr-only"> to {who}</span>
        </button>
        {status}
      </div>
    );
  }

  if (state === "posted") {
    return (
      <div className="mt-4 rounded-[12px] bg-wash p-4">
        <p className="whitespace-pre-line break-words">{posted}</p>
        {postedOn && <p className="mt-1 text-sm text-soft">{postedOn}</p>}
      </div>
    );
  }

  const changed = text.trim() !== draft.trim();
  const post = (
    <button type="button" className="btn btn-ink" disabled={busy} onClick={() => run("post", () => approveReply(reviewKey, text))}>
      {busy && job === "post" ? "Sending..." : source === "google" ? "Post reply" : "Mark as answered"}
    </button>
  );
  if (!editing) {
    return (
      <div className="mt-4 rounded-[12px] bg-wash p-4">
        <p className="whitespace-pre-line break-words"><span className="sr-only">Your reply to {who}: </span>{text}</p>
        <div className="mt-3 flex items-center gap-5">
          {post}
          <button type="button" className="min-h-11 font-bold underline underline-offset-4" disabled={busy} onClick={() => setEditing(true)}>Change</button>
        </div>
        {status}
      </div>
    );
  }
  return (
    <div className="mt-4 rounded-[12px] bg-wash p-4">
      <label htmlFor={id} className="sr-only">Your reply to {who}</label>
      <textarea
        id={id}
        autoFocus
        className="field block min-h-28 [field-sizing:content]"
        maxLength={4000}
        value={text}
        readOnly={busy}
        onChange={(e) => {
          setText(e.target.value);
          setNote(null);
        }}
      />
      <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1">
        {post}
        {changed && (
          <button type="button" className="min-h-11 font-bold underline underline-offset-4" disabled={busy} onClick={() => run("save", () => saveDraft(reviewKey, text))}>
            {busy && job === "save" ? "Saving..." : "Save for later"}
          </button>
        )}
        <button type="button" className="min-h-11 font-bold underline underline-offset-4" disabled={busy} onClick={() => run("write", () => redraftReply(reviewKey))}>
          {busy && job === "write" ? "Writing..." : "Write another"}
        </button>
        <button type="button" className="min-h-11 font-bold underline underline-offset-4" disabled={busy} onClick={() => run("skip", () => skipReply(reviewKey))}>
          No reply
        </button>
      </div>
      {status}
    </div>
  );
}
