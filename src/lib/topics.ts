/** What a review says about each topic, and how that turns into a topic rating. */
import {
  subjectBucketsForReview,
  type SubjectBucketId,
} from "@/lib/bucketIntelligence";
import {
  complaintSubjectsForReview,
  praisedSubjectsForReview,
  topicRating,
} from "@/lib/topicComplaints";

export type TopicId = SubjectBucketId;
export type TopicKind = "complaint" | "praise" | "mention";
/** `quote` is always an exact piece of the review text. */
export type TopicTag = { id: TopicId; kind: TopicKind; quote?: string };

/** Display order and plain names. */
export const TOPICS: Array<{ id: TopicId; label: string; about: string }> = [
  { id: "food_drinks", label: "Food", about: "taste, freshness, temperature, portion size, drinks" },
  { id: "staff_service", label: "Service", about: "staff behaviour, waiting time, attention, being ignored" },
  { id: "stock_items_orders", label: "Orders", about: "wrong, missing or mixed-up items, things sold out" },
  { id: "pricing_trust", label: "Price", about: "value for money, bills, extra charges, refunds" },
  { id: "cleanliness_ambience", label: "Cleanliness", about: "hygiene, washrooms, noise, seating, mood of the place" },
  { id: "delivery_ops", label: "Delivery", about: "late or cold delivery, riders, packaging, spills" },
];

export const TOPIC_IDS = TOPICS.map((t) => t.id);
const LABELS = new Map(TOPICS.map((t) => [t.id, t.label]));
export const topicLabel = (id: TopicId): string => LABELS.get(id) ?? id;

/** Google adds both languages to one comment; keep the English half for reading. */
export function readableText(comment: string | null | undefined): string {
  const text = (comment ?? "").trim();
  if (!/\(Translated by Google\)/i.test(text)) return text;
  /** Either "(Translated by Google) English (Original) other" or "other (Translated by Google) English". */
  const afterMark = text.split(/\(Translated by Google\)/i)[1] ?? "";
  return afterMark.split(/\(Original\)/i)[0].trim() || text;
}

/** Keyword reading: instant and free, used until the AI has read the review. */
export function readTopicsWithRules(comment: string | null): TopicTag[] {
  const text = readableText(comment);
  if (!text) return [];
  const complaints = new Set(complaintSubjectsForReview(text, null));
  const praised = new Set(praisedSubjectsForReview(text, null));
  const mentioned = new Set([...subjectBucketsForReview(text, null), ...complaints, ...praised]);
  return TOPIC_IDS.filter((id) => mentioned.has(id)).map((id) => ({
    id,
    kind: complaints.has(id) ? "complaint" : praised.has(id) ? "praise" : "mention",
  }));
}

/** Stored JSON → tags. Anything unexpected is dropped. */
export function parseTopics(raw: unknown): TopicTag[] {
  if (!Array.isArray(raw)) return [];
  const out: TopicTag[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const { id, kind, quote } = item as Record<string, unknown>;
    if (!TOPIC_IDS.includes(id as TopicId)) continue;
    if (kind !== "complaint" && kind !== "praise" && kind !== "mention") continue;
    if (out.some((t) => t.id === id)) continue;
    out.push({ id: id as TopicId, kind, ...(typeof quote === "string" && quote ? { quote } : {}) });
  }
  return out;
}

/** Set rules, not AI: a complaint counts as at most 2 stars, praise as at least 4. */
export function ratingForTopic(stars: number, tag: TopicTag): number {
  return topicRating(stars, tag.kind === "complaint", tag.kind === "praise");
}
