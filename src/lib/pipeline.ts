/** After reviews arrive: read them, flag serious ones, draft replies. Safe to run again at any time. */
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { READ_BATCH_SIZE, readReviewsWithAi, type Reading } from "@/lib/aiReader";
import { llmConfigured } from "@/lib/llm";
import { canAutoReply, postReply } from "@/lib/replies";
import { draftReply, plainReply } from "@/lib/replyWriter";
import { countReviews, findReviews, updateReview, type StoredReview } from "@/lib/reviewStore";
import { seriousReasonsFor } from "@/lib/serious";
import { readTopicsWithRules } from "@/lib/topics";

/** Older reviews keep the free keyword reading. */
const AI_DAYS = 120;
/** Replies to very old reviews look odd, so only recent ones get a draft. */
const DRAFT_DAYS = 30;
const PARALLEL = 5;

const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000);
const HAS_TEXT_AI: Prisma.ExternalReviewWhereInput & Prisma.ReviewWhereInput = { topicsSource: "rules" };

async function inParallel<T>(items: T[], size: number, work: (item: T) => Promise<void>) {
  const queue = [...items];
  await Promise.all(
    Array.from({ length: size }, async () => {
      for (let item = queue.shift(); item !== undefined; item = queue.shift()) await work(item);
    })
  );
}

async function raiseSeriousAlert(ownerId: string, r: StoredReview, reasons: string[]) {
  /** Only recent reviews: a first import of old reviews must not flood the owner. */
  if (reasons.length === 0 || r.time < daysAgo(14)) return;
  await prisma.alert.upsert({
    where: { dedupeKey: `serious:${r.key}` },
    create: {
      ownerId,
      kind: "serious",
      title: `${reasons[0]}: ${r.brandName}, ${r.outletName}`,
      body: r.text.slice(0, 180),
      href: `/app/reviews?view=held&open=${encodeURIComponent(r.key)}`,
      dedupeKey: `serious:${r.key}`,
    },
    update: {},
  });
}

async function saveReading(ownerId: string, r: StoredReview, reading: Reading | null) {
  const serious = [...new Set([...seriousReasonsFor(r.text), ...(reading?.serious ?? [])])];
  await updateReview(r.key, {
    topics: (reading?.topics ?? readTopicsWithRules(r.text)) as unknown as Prisma.InputJsonValue,
    topicsSource: reading ? "ai" : "rules",
    mood: reading?.mood ?? null,
    seriousReasons: serious,
    ...(serious.length && r.replyState === "draft" ? { replyState: "held" } : {}),
  });
  await raiseSeriousAlert(ownerId, r, serious);
}

export type PipelineResult = { read: number; drafted: number; autoPosted: number; left: number };

export async function processOwner(ownerId: string, budgetMs = 45_000): Promise<PipelineResult> {
  const deadline = Date.now() + budgetMs;
  const out = { read: 0, drafted: 0, autoPosted: 0, left: 0 };
  const owner = await prisma.user.findUniqueOrThrow({ where: { id: ownerId }, select: { isDemo: true } });

  /** 1. Free keyword reading for anything new, so scores are right straight away. */
  while (Date.now() < deadline) {
    const fresh = await findReviews({ ownerId, both: { topicsSource: null } }, { skip: 0, take: 200 });
    if (fresh.length === 0) break;
    await inParallel(fresh, 10, (r) => saveReading(ownerId, r, null));
  }
  if (owner.isDemo) {
    /** The demo never calls the AI or Google, so new demo reviews get the plain draft. */
    const fresh = await findReviews({ ownerId, both: { replyState: "none", replyDraft: null } }, { skip: 0, take: 100 });
    await inParallel(fresh.filter((r) => r.source !== "import"), 10, (r) =>
      updateReview(r.key, { replyDraft: plainReply(r), replyState: r.serious.length > 0 ? "held" : "draft" })
    );
    return out;
  }

  /** 2. AI reading of recent reviews that have words. */
  const useAi = llmConfigured();
  const recent = { ownerId, from: daysAgo(AI_DAYS), both: HAS_TEXT_AI };
  if (useAi) {
    const waiting = await findReviews(recent, { skip: 0, take: 1000 });
    const empty = waiting.filter((r) => !r.text.trim());
    await inParallel(empty, 10, (r) => updateReview(r.key, { topicsSource: "ai", topics: [] }));
    const withText = waiting.filter((r) => r.text.trim());
    const batches: StoredReview[][] = [];
    for (let i = 0; i < withText.length; i += READ_BATCH_SIZE) batches.push(withText.slice(i, i + READ_BATCH_SIZE));
    let failures = 0;
    await inParallel(batches, PARALLEL, async (batch) => {
      if (Date.now() > deadline || failures >= 3) return;
      try {
        const readings = await readReviewsWithAi(batch.map((r) => ({ rating: r.rating, comment: r.text })));
        for (const [i, reading] of readings.entries()) {
          if (!reading) continue;
          await saveReading(ownerId, batch[i], reading);
          out.read++;
        }
      } catch (err) {
        failures++;
        console.error("AI reading failed; keyword reading stays", err);
      }
    });
  }

  /** 3. Draft replies. Serious ones are held. Nothing is sent unless the brand turned that on. */
  const auto = new Set(
    (await prisma.business.findMany({ where: { ownerId, autoReplyGood: true }, select: { id: true } })).map((b) => b.id)
  );
  const toDraft = (
    await findReviews(
      { ownerId, from: daysAgo(DRAFT_DAYS), both: { replyState: "none", topicsSource: { not: null } } },
      { skip: 0, take: 300 }
    )
  ).filter((r) => r.source !== "import" && !r.replyText);
  await inParallel(toDraft, PARALLEL, async (r) => {
    if (Date.now() > deadline) return;
    const draft = await draftReply({
      rating: r.rating,
      comment: r.text,
      reviewerName: r.reviewerName,
      brand: r.brandName,
      topics: r.topics,
      serious: r.serious,
    });
    await updateReview(r.key, { replyDraft: draft, replyState: r.serious.length > 0 ? "held" : "draft" });
    out.drafted++;
    if (auto.has(r.brandId) && canAutoReply(r)) {
      try {
        await postReply(ownerId, r.key, draft);
        out.autoPosted++;
      } catch (err) {
        console.error("Automatic reply failed; draft kept", err);
      }
    }
  });
  out.left = useAi ? await countReviews(recent) : 0;
  return out;
}
