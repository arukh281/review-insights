import { MarkedText, Stars } from "@/components/ui";
import { shortDate, timeAgo } from "@/lib/dates";
import type { StoredReview } from "@/lib/reviewStore";
import { readableText } from "@/lib/topics";
import { ReplyBox } from "./ReplyBox";

/** The guest's words come first. Everything about them is one quiet line. */
export function ReviewRow({ r, first }: { r: StoredReview; first: boolean }) {
  const text = readableText(r.text);
  const who = r.reviewerName || "Guest";
  return (
    <li id={r.key} className="border-t border-line py-6">
      <article>
        {r.serious.length > 0 && <p className="mb-1 font-bold text-fix">{r.serious[0]}</p>}
        <h2 className="sr-only">Review by {who}</h2>
        <p className="whitespace-pre-line break-words text-lg leading-relaxed">
          {text ? <MarkedText text={text} topics={r.topics} /> : <span className="text-soft">Stars only, no words.</span>}
        </p>
        <p className="mt-2 flex flex-wrap items-center gap-x-3 text-sm text-soft">
          <Stars value={r.rating} />
          <span>{r.brandName}, {r.outletName} · <time dateTime={r.time.toISOString()}>{timeAgo(r.time)}</time></span>
        </p>
        <ReplyBox
          reviewKey={r.key}
          source={r.source}
          state={r.replyState}
          draft={r.replyDraft ?? ""}
          posted={r.replyText ?? ""}
          postedOn={r.replyTime ? shortDate(r.replyTime) : null}
          who={who}
          first={first}
        />
      </article>
    </li>
  );
}
