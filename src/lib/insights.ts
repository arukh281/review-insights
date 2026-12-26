/** Scores and rankings. Set rules only: the same reviews always give the same answer. */
import {
  bandFromHealth,
  healthScoreFromRatings,
  priorityScore,
  trendMultiplierFromHealths,
} from "@/lib/bucketIntelligence";
import { BAND_LABEL, RANGES, type Band } from "@/lib/insightLabels";
import { findReviews, type StoredReview } from "@/lib/reviewStore";
import { TOPICS, ratingForTopic, type TopicId } from "@/lib/topics";

/** Fewer mentions than this is one guest's bad day, not a pattern. */
export const MIN_MENTIONS = 3;
/** One complaint alone never puts a topic on the fix list. */
export const MIN_COMPLAINTS = 2;

export function parseDays(raw: string | string[] | undefined): number {
  const n = Number(Array.isArray(raw) ? raw[0] : raw);
  return RANGES.some((r) => r.days === n) ? n : 30;
}

export { BAND_LABEL, RANGES, type Band };

export type Evidence = { key: string; text: string; quote?: string; rating: number; time: Date; outletName: string; brandName: string };
export type TopicScore = {
  id: TopicId;
  label: string;
  score: number | null;
  band: Band;
  /** Points up or down on the period before. null when there was too little to compare. */
  change: number | null;
  mentions: number;
  complaints: number;
  praises: number;
  urgency: number;
  evidence: Evidence[];
};
export type Totals = {
  reviews: number;
  average: number | null;
  averageBefore: number | null;
  score: number | null;
  band: Band;
  change: number | null;
  happy: number;
  unhappy: number;
};
export type OutletSummary = Totals & {
  outletId: string;
  outletName: string;
  brandId: string;
  brandName: string;
  topics: TopicScore[];
};
export type Fix = TopicScore & { outletId: string; outletName: string; brandId: string; brandName: string };
export type TrendPoint = { from: string; average: number | null; reviews: number };
export type Overview = {
  days: number;
  totals: Totals;
  topics: TopicScore[];
  /** Most urgent first. Healthy topics never appear. */
  fixes: Fix[];
  /** What outlets do best, strongest first. */
  wins: Fix[];
  outlets: OutletSummary[];
  trend: TrendPoint[];
};

function bandOf(score: number | null, count: number): Band {
  if (score === null || count < MIN_MENTIONS) return "none";
  const band = bandFromHealth(score);
  return band === "red" ? "fix" : band === "amber" ? "watch" : "good";
}

export function scoreTopics(now: StoredReview[], before: StoredReview[]): TopicScore[] {
  return TOPICS.map(({ id, label }) => {
    const ratings: number[] = [];
    const evidence: Array<Evidence & { kind: string; topicRating: number }> = [];
    let complaints = 0;
    let praises = 0;
    for (const r of now) {
      const tag = r.topics.find((t) => t.id === id);
      if (!tag) continue;
      const topicRating = ratingForTopic(r.rating, tag);
      ratings.push(topicRating);
      if (tag.kind === "complaint") complaints++;
      if (tag.kind === "praise") praises++;
      if (r.text) {
        evidence.push({
          key: r.key, text: r.text, quote: tag.quote, rating: r.rating, time: r.time,
          outletName: r.outletName, brandName: r.brandName, kind: tag.kind, topicRating,
        });
      }
    }
    const old = before.flatMap((r) => {
      const tag = r.topics.find((t) => t.id === id);
      return tag ? [ratingForTopic(r.rating, tag)] : [];
    });
    const score = healthScoreFromRatings(ratings);
    const oldScore = healthScoreFromRatings(old);
    const band = bandOf(score, ratings.length);
    const wanted = band === "good" ? "praise" : "complaint";
    return {
      id,
      label,
      score,
      band,
      change: score !== null && oldScore !== null && old.length >= MIN_MENTIONS && ratings.length >= MIN_MENTIONS ? score - oldScore : null,
      mentions: ratings.length,
      complaints,
      praises,
      urgency:
        band === "none" || complaints < MIN_COMPLAINTS
          ? 0
          : priorityScore({
              taggedCountWindow: ratings.length,
              healthScore: score,
              trendMultiplier: trendMultiplierFromHealths(score, oldScore, old.length),
            }),
      evidence: evidence
        .filter((e) => e.kind === wanted)
        .sort((a, b) => Number(Boolean(b.quote)) - Number(Boolean(a.quote)) || (wanted === "praise" ? b.rating - a.rating : 0) || b.time.getTime() - a.time.getTime())
        .slice(0, 4)
        .map(({ key, text, quote, rating, time, outletName, brandName }) => ({ key, text, quote, rating, time, outletName, brandName })),
    };
  });
}

const mean = (list: StoredReview[]) => (list.length ? list.reduce((s, r) => s + r.rating, 0) / list.length : null);

export function totalsOf(now: StoredReview[], before: StoredReview[]): Totals {
  const score = healthScoreFromRatings(now.map((r) => r.rating));
  const old = healthScoreFromRatings(before.map((r) => r.rating));
  return {
    reviews: now.length,
    average: mean(now),
    averageBefore: mean(before),
    score,
    band: bandOf(score, now.length),
    change: score !== null && old !== null && now.length >= MIN_MENTIONS && before.length >= MIN_MENTIONS ? score - old : null,
    happy: now.filter((r) => r.rating >= 4).length,
    unhappy: now.filter((r) => r.rating <= 2).length,
  };
}

export async function getOverview(
  ownerId: string,
  outlets: Array<{ id: string; name: string; brandId: string; brandName: string }>,
  options: { days: number; brandId?: string; outletId?: string; end?: Date }
): Promise<Overview> {
  const { days } = options;
  const chosen = outlets.filter(
    (o) => (!options.brandId || o.brandId === options.brandId) && (!options.outletId || o.id === options.outletId)
  );
  const end = options.end ?? new Date();
  const start = new Date(end.getTime() - days * 86_400_000);
  const all = chosen.length
    ? await findReviews({
        ownerId,
        outletIds: chosen.map((o) => o.id),
        from: new Date(start.getTime() - days * 86_400_000),
        to: end,
      })
    : [];
  const now = all.filter((r) => r.time >= start);
  const before = all.filter((r) => r.time < start);

  const summaries: OutletSummary[] = chosen.map((o) => {
    const mine = now.filter((r) => r.outletId === o.id);
    const old = before.filter((r) => r.outletId === o.id);
    return {
      outletId: o.id, outletName: o.name, brandId: o.brandId, brandName: o.brandName,
      ...totalsOf(mine, old),
      topics: scoreTopics(mine, old),
    };
  });
  const perTopic: Fix[] = summaries.flatMap((s) =>
    s.topics.map((t) => ({ ...t, outletId: s.outletId, outletName: s.outletName, brandId: s.brandId, brandName: s.brandName }))
  );

  const steps = days <= 7 ? 7 : days <= 30 ? 10 : 12;
  const stepMs = (days * 86_400_000) / steps;
  const trend = Array.from({ length: steps }, (_, i) => {
    const from = new Date(start.getTime() + i * stepMs);
    const part = now.filter((r) => r.time >= from && r.time.getTime() < from.getTime() + stepMs);
    return { from: from.toISOString(), average: mean(part), reviews: part.length };
  });

  return {
    days,
    totals: totalsOf(now, before),
    topics: scoreTopics(now, before),
    fixes: perTopic.filter((t) => t.urgency > 0).sort((a, b) => b.urgency - a.urgency),
    wins: perTopic
      .filter((t) => t.band === "good")
      .sort((a, b) => (b.score ?? 0) * Math.log(b.mentions + 1) - (a.score ?? 0) * Math.log(a.mentions + 1)),
    outlets: summaries.sort((a, b) => (a.score ?? 101) - (b.score ?? 101)),
    trend,
  };
}

/** A plain first step for each topic. Written by hand, not by AI. */
export const FIRST_STEP: Record<TopicId, string> = {
  food_drinks: "Taste the dishes guests name at the start of each shift.",
  staff_service: "Put one person in charge of the door and waiting tables at busy hours.",
  stock_items_orders: "Read the order back to the guest, and check it again before it leaves the counter.",
  pricing_trust: "Go through one day of bills and check every extra charge is explained.",
  cleanliness_ambience: "Check tables and washrooms every hour, and sign the sheet.",
  delivery_ops: "Seal and photograph each parcel, and note the time the rider collects it.",
};
