import Link from "next/link";
import { MarkedText, Stars } from "@/components/ui";
import { shortDate, timeAgo } from "@/lib/dates";
import type { StoredReview } from "@/lib/reviewStore";
import { readableText, topicLabel, type TopicKind } from "@/lib/topics";
import { ReplyBox } from "./ReplyBox";

const SOURCE = { google: "Google", qr: "Guest form", import: "Uploaded" } as const;
const KIND: Record<TopicKind, { word: string; chip: string }> = {
  complaint: { word: "complaint", chip: "bg-fix-wash text-fix" },
  praise: { word: "praise", chip: "bg-yellow text-ink" },
  mention: { word: "mentioned", chip: "bg-wash text-soft" },
};

export function ReviewRow({ r }: { r: StoredReview }) {
  const text = readableText(r.text);
  const who = r.reviewerName || "Guest";
  return (
    <li id={r.key} className="border-t border-line py-7">
      <article className="grid gap-x-10 gap-y-5 lg:grid-cols-[1.1fr_1fr]">
        <div className="min-w-0">
          {r.serious.length > 0 && (
            <p className="mb-3 rounded-[10px] bg-fix px-4 py-2 font-bold text-white">Serious: {r.serious.join(", ")}</p>
          )}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <Stars value={r.rating} size={18} />
            <h2 className="text-base">
              {r.brandName}, {r.outletName}
            </h2>
          </div>
          <p className="mt-1 text-sm text-soft">
            {who} · {SOURCE[r.source]} · <time dateTime={r.time.toISOString()}>{timeAgo(r.time)}</time>
          </p>
          <p className="mt-3 whitespace-pre-line break-words leading-relaxed">
            {text ? <MarkedText text={text} topics={r.topics} /> : <span className="text-soft">Stars only, no words.</span>}
          </p>
          {r.topics.length > 0 && (
            <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Topics">
              {r.topics.map((t) => (
                <li key={t.id} className={`chip ${KIND[t.kind].chip}`}>
                  {topicLabel(t.id)}: {KIND[t.kind].word}
                </li>
              ))}
            </ul>
          )}
          {r.source === "qr" && r.guest && (
            <Link href={`/app/guests?q=${encodeURIComponent(r.guest.phoneLast4)}`} className="link mt-2 inline-flex min-h-11 items-center">
              Left a phone number
            </Link>
          )}
        </div>
        <div className="min-w-0">
          <ReplyBox
            reviewKey={r.key}
            source={r.source}
            state={r.replyState}
            draft={r.replyDraft ?? ""}
            posted={r.replyText ?? ""}
            postedOn={r.replyTime ? shortDate(r.replyTime) : null}
            who={who}
          />
        </div>
      </article>
    </li>
  );
}
