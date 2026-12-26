/**
 * Deterministic “subject bucket” layer on top of lexical `THEME_BUCKETS`.
 * Scoring weights are documented inline — no ML/embeddings.
 *
 * Vertical note: `THEME_BUCKETS` / theme names skew hospitality (food, etc.).
 * Subject buckets stay stable IDs for the API; labels + `SUBJECT_DIRECT_KEYWORDS`
 * are widened so retail / apparel / services still map into the same buckets
 * (e.g. fabric → quality bucket, fitting room → staff & service).
 */
import {
  isKeywordMatchNegated,
  matchedThemeNames,
} from "@/lib/reviewTextThemes";

export type SubjectBucketId =
  | "staff_service"
  | "food_drinks"
  | "cleanliness_ambience"
  | "stock_items_orders"
  | "pricing_trust"
  | "delivery_ops";

/** RAG health bands (0–100 scale). */
const HEALTH_RED_MAX = 39;
const HEALTH_AMBER_MAX = 69;

/** Penalty: up to this many points scaled by share of ≤2★ in-bucket (window). */
const LOW_STAR_SHARE_PENALTY_MAX = 15;

/** Minimum tagged reviews in prior window to trust trend multiplier. */
const PRIOR_WINDOW_MIN_COUNT = 3;

/** Worsening: priorHealth - windowHealth above this starts boosting priority. */
const WORSENING_HEALTH_DELTA_THRESHOLD = 5;

/** `priority ≈ count * stress * trend` — trend multiplier capped. */
const TREND_MULTIPLIER_MAX = 2;

/** Lexical theme title → one-or-many subject buckets (deterministic). */
const THEME_TO_SUBJECT_BUCKETS: Record<string, SubjectBucketId[]> = {
  "Service speed / wait time": ["staff_service"],
  "Staff behavior": ["staff_service"],
  Cleanliness: ["cleanliness_ambience"],
  "Food & product quality": ["food_drinks"],
  "Food safety": ["food_drinks", "cleanliness_ambience"],
  "Order accuracy": ["stock_items_orders"],
  "Pricing / value": ["pricing_trust"],
  "Refunds / billing": ["pricing_trust"],
  "Scam / trust": ["pricing_trust"],
  Ambience: ["cleanliness_ambience"],
  "Pests / contamination": ["cleanliness_ambience", "food_drinks"],
  "Hair / foreign object": ["stock_items_orders", "food_drinks"],
  "Portion size": ["food_drinks", "stock_items_orders"],
  "Packaging / delivery": ["delivery_ops"],
};

/** Extra subject signals not covered by theme names (word-boundary match). */
const SUBJECT_DIRECT_KEYWORDS: Record<SubjectBucketId, readonly string[]> = {
  staff_service: [
    "service",
    "support",
    "staff",
    "wait time",
    "cashier",
    "server",
    "hostess",
    "front desk",
    "customer service",
    "helpful staff",
    "rude staff",
    "sales associate",
    "shop assistant",
    "fitting room",
    "dressing room",
    "stylist",
    "personal shopper",
    "checkout line",
    "queue at checkout",
    "long line",
  ],
  food_drinks: [
    "menu",
    "food",
    "foods",
    "dish",
    "dishes",
    "cuisine",
    "appetizer",
    "appetiser",
    "entree",
    "dessert",
    "snack",
    "coffee",
    "drink",
    "beverage",
    "juice",
    "soda",
    "tea",
    "beer",
    "wine",
    "cocktail",
    "smoothie",
    "latte",
    "espresso",
    "meal",
    "breakfast",
    "lunch",
    "dinner",
    "product",
    "products",
    "merchandise",
    "goods",
    "purchase",
    "lesson",
    "lessons",
    "curriculum",
    "coursework",
    "workshop",
    "tutorial",
    "tutoring",
    "homework",
    "lecture",
    "lectures",
    "module",
    "semester",
    "textbook",
    "instrument",
    "equipment",
    "haircut",
    "highlights",
    "color job",
    "manicure",
    "pedicure",
    "facial",
    "massage",
    "workout",
    "workmanship",
    "craftsmanship",
    "cheaply made",
    "poorly made",
    "flimsy",
    "shoddy",
    "poor quality",
    "bad quality",
    "low quality",
    "terrible quality",
    "subpar",
    "not durable",
    "fabric quality",
    "poor stitching",
    "stitching undone",
    "threads loose",
    "seam ripped",
    "material feels",
    "fabric feels",
    "pilling",
    "faded after",
    "zipper broke",
    "button fell",
    "smelled chemical",
    "defective item",
    "broke",
    "broken",
    "snapped",
    "cracked",
    "jammed",
    "fell apart",
    "stopped working",
    "won't turn on",
    "won't charge",
    "doesn't work",
    "didn't work",
    "defective",
    "faulty",
  ],
  cleanliness_ambience: [
    "restroom",
    "bathroom",
    "toilet",
    "seating area",
    "messy store",
    "dirty floor",
    "fitting room was dirty",
    "dressing room dirty",
    "crowded store",
    "store layout",
  ],
  stock_items_orders: [
    "out of stock",
    "sold out",
    "unavailable",
    "shelf",
    "aisle",
    "sku",
    "wrong size",
    "size runs small",
    "size runs large",
    "size chart",
    "hemmed wrong",
    "alteration",
    "exchange",
    "received wrong item",
    "missing item from order",
    "not what i ordered",
  ],
  pricing_trust: [
    "overcharge",
    "hidden fee",
    "receipt",
    "sale price",
    "markdown",
    "coupon did not work",
    "charged twice",
  ],
  delivery_ops: [
    "uber eats",
    "doordash",
    "grubhub",
    "courier",
    "shipping",
    "tracking number",
    "package arrived",
    "late shipment",
    "usps",
    "fedex",
    "ups",
    "return label",
  ],
};

function normalize(s: string) {
  return s.toLowerCase();
}

function includesAnyKeyword(text: string, needles: readonly string[]) {
  for (const n of needles) {
    const escaped = n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const re = new RegExp(`\\b${escaped}\\b`, "gi");
    let m: RegExpExecArray | null;
    while ((m = re.exec(text)) !== null) {
      if (!isKeywordMatchNegated(text, m.index, m[0].length)) return true;
    }
  }
  return false;
}

export function subjectBucketsForReview(
  comment: string | null,
  aiSummary: string | null
): SubjectBucketId[] {
  const combined = normalize(`${comment ?? ""} ${aiSummary ?? ""}`);
  const subjects = new Set<SubjectBucketId>();

  for (const theme of matchedThemeNames(comment, aiSummary)) {
    const mapped = THEME_TO_SUBJECT_BUCKETS[theme];
    if (mapped) {
      for (const s of mapped) subjects.add(s);
    }
  }

  if (combined) {
    for (const sid of Object.keys(SUBJECT_DIRECT_KEYWORDS) as SubjectBucketId[]) {
      if (includesAnyKeyword(combined, SUBJECT_DIRECT_KEYWORDS[sid])) {
        subjects.add(sid);
      }
    }
  }

  return Array.from(subjects);
}

function meanRating(ratings: number[]): number | null {
  if (ratings.length === 0) return null;
  return ratings.reduce((a, b) => a + b, 0) / ratings.length;
}

/**
 * Base health from mean 1–5 topic rating (see `topicRating`) → 0–100, then subtract up to
 * `LOW_STAR_SHARE_PENALTY_MAX` based on fraction of ≤2★ mentions in bucket.
 */
export function healthScoreFromRatings(ratings: number[]): number | null {
  if (ratings.length === 0) return null;
  const avg = meanRating(ratings)!;
  let health = ((avg - 1) / 4) * 100;
  const low = ratings.filter((r) => r <= 2).length;
  const lowShare = low / ratings.length;
  health -= LOW_STAR_SHARE_PENALTY_MAX * lowShare;
  return Math.max(0, Math.min(100, Math.round(health)));
}

export function bandFromHealth(health: number | null): "red" | "amber" | "green" | "neutral" {
  if (health == null) return "neutral";
  if (health <= HEALTH_RED_MAX) return "red";
  if (health <= HEALTH_AMBER_MAX) return "amber";
  return "green";
}

/**
 * `trendMultiplier` in [1, TREND_MULTIPLIER_MAX] when prior window health
 * is meaningfully higher than current (worsening).
 */
export function trendMultiplierFromHealths(
  windowHealth: number | null,
  priorHealth: number | null,
  priorCount: number
): number {
  if (
    windowHealth == null ||
    priorHealth == null ||
    priorCount < PRIOR_WINDOW_MIN_COUNT
  ) {
    return 1;
  }
  const delta = priorHealth - windowHealth;
  if (delta <= WORSENING_HEALTH_DELTA_THRESHOLD) return 1;
  const extra = Math.min(1, (delta - WORSENING_HEALTH_DELTA_THRESHOLD) / 35);
  return 1 + extra * (TREND_MULTIPLIER_MAX - 1);
}

export function priorityScore(params: {
  taggedCountWindow: number;
  healthScore: number | null;
  trendMultiplier: number;
}): number {
  const { taggedCountWindow, healthScore, trendMultiplier } = params;
  if (taggedCountWindow === 0 || healthScore == null) return 0;
  /** Working well: never urgent, however many guests mention it. */
  if (bandFromHealth(healthScore) === "green") return 0;
  const stress = (100 - healthScore) / 100;
  return Math.round(taggedCountWindow * stress * trendMultiplier * 100) / 100;
}

