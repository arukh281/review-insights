/**
 * Google reviews and guest-form reviews live in two tables. This gives both one shape.
 * A review key is "g:<id>" (Google) or "i:<id>" (guest form or uploaded file).
 */
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { parseTopics, type TopicTag } from "@/lib/topics";

export type ReplyState = "none" | "draft" | "held" | "posted" | "skipped";
export type ReviewSource = "google" | "qr" | "import";

export type StoredReview = {
  key: string;
  source: ReviewSource;
  rating: number;
  text: string;
  reviewerName: string | null;
  time: Date;
  outletId: string;
  outletName: string;
  brandId: string;
  brandName: string;
  topics: TopicTag[];
  topicsSource: string | null;
  mood: string | null;
  serious: string[];
  replyDraft: string | null;
  replyState: ReplyState;
  replyText: string | null;
  replyTime: Date | null;
  guest: { id: string; name: string | null; phoneLast4: string } | null;
};

export type ReviewFields = {
  topics?: Prisma.InputJsonValue;
  topicsSource?: string | null;
  mood?: string | null;
  seriousReasons?: string[];
  replyDraft?: string | null;
  replyState?: ReplyState;
  replyText?: string | null;
  replyUpdateTime?: Date | null;
};

const outletSelect = { select: { id: true, name: true, business: { select: { id: true, displayName: true } } } } as const;
const googleInclude = { location: { select: { outlet: outletSelect } } } as const;
const internalInclude = {
  businessLocation: outletSelect,
  guest: { select: { id: true, name: true, phoneLast4: true } },
} as const;

type GoogleRow = Prisma.ExternalReviewGetPayload<{ include: typeof googleInclude }>;
type InternalRow = Prisma.ReviewGetPayload<{ include: typeof internalInclude }>;

type Shared = Pick<
  GoogleRow,
  "id" | "rating" | "reviewerName" | "topics" | "topicsSource" | "mood" | "seriousReasons" | "replyDraft" | "replyState" | "replyText" | "replyUpdateTime"
>;

function shape(
  row: Shared,
  outlet: { id: string; name: string; business: { id: string; displayName: string } } | null,
  rest: Pick<StoredReview, "key" | "source" | "text" | "time" | "guest">
): StoredReview | null {
  if (!outlet) return null;
  return {
    ...rest,
    rating: row.rating,
    reviewerName: row.reviewerName,
    outletId: outlet.id,
    outletName: outlet.name,
    brandId: outlet.business.id,
    brandName: outlet.business.displayName,
    topics: parseTopics(row.topics),
    topicsSource: row.topicsSource,
    mood: row.mood,
    serious: row.seriousReasons,
    replyDraft: row.replyDraft,
    replyState: row.replyState as ReplyState,
    replyText: row.replyText,
    replyTime: row.replyUpdateTime,
  };
}

const fromGoogle = (r: GoogleRow) =>
  shape(r, r.location.outlet, { key: `g:${r.id}`, source: "google", text: r.comment ?? "", time: r.createTime, guest: null });
const fromInternal = (r: InternalRow) =>
  shape(r, r.businessLocation, {
    key: `i:${r.id}`,
    source: r.source === "import" ? "import" : "qr",
    text: r.userReview,
    time: r.createdAt,
    guest: r.guest,
  });

export type ReviewWhere = {
  ownerId: string;
  outletIds?: string[];
  from?: Date;
  to?: Date;
  /** Same field names exist on both tables. */
  both?: Prisma.ExternalReviewWhereInput & Prisma.ReviewWhereInput;
  /** Google rows only / guest rows only. */
  source?: ReviewSource;
  search?: string;
};

function wheres(w: ReviewWhere) {
  const time = { ...(w.from ? { gte: w.from } : {}), ...(w.to ? { lt: w.to } : {}) };
  const hasTime = Boolean(w.from || w.to);
  const outlet = {
    business: { ownerId: w.ownerId },
    ...(w.outletIds ? { id: { in: w.outletIds } } : {}),
  };
  const google: Prisma.ExternalReviewWhereInput = {
    ...(w.both as Prisma.ExternalReviewWhereInput),
    location: { link: { ownerId: w.ownerId }, outlet },
    ...(hasTime ? { createTime: time } : {}),
    ...(w.search ? { comment: { contains: w.search, mode: "insensitive" } } : {}),
  };
  const internal: Prisma.ReviewWhereInput = {
    ...(w.both as Prisma.ReviewWhereInput),
    businessLocation: outlet,
    ...(hasTime ? { createdAt: time } : {}),
    ...(w.search ? { userReview: { contains: w.search, mode: "insensitive" } } : {}),
    ...(w.source && w.source !== "google" ? { source: w.source } : {}),
  };
  return {
    google: !w.source || w.source === "google" ? google : null,
    internal: w.source !== "google" ? internal : null,
  };
}

/** Newest first. */
export async function findReviews(w: ReviewWhere, page?: { skip: number; take: number }): Promise<StoredReview[]> {
  const { google, internal } = wheres(w);
  /** Two sorted lists are merged, so each side is read up to the end of the page. */
  const take = page ? page.skip + page.take : undefined;
  const [g, i] = await Promise.all([
    google
      ? prisma.externalReview.findMany({ where: google, include: googleInclude, orderBy: [{ createTime: "desc" }, { id: "asc" }], take })
      : [],
    internal
      ? prisma.review.findMany({ where: internal, include: internalInclude, orderBy: [{ createdAt: "desc" }, { id: "asc" }], take })
      : [],
  ]);
  const all = [...g.map(fromGoogle), ...i.map(fromInternal)]
    .filter((r): r is StoredReview => r !== null)
    .sort((a, b) => b.time.getTime() - a.time.getTime());
  return page ? all.slice(page.skip, page.skip + page.take) : all;
}

export async function countReviews(w: ReviewWhere): Promise<number> {
  const { google, internal } = wheres(w);
  const [g, i] = await Promise.all([
    google ? prisma.externalReview.count({ where: google }) : 0,
    internal ? prisma.review.count({ where: internal }) : 0,
  ]);
  return g + i;
}

export async function getReview(ownerId: string, key: string): Promise<StoredReview | null> {
  const id = key.slice(2);
  if (key.startsWith("g:")) {
    const row = await prisma.externalReview.findFirst({
      where: { id, location: { link: { ownerId } } },
      include: googleInclude,
    });
    return row && fromGoogle(row);
  }
  if (key.startsWith("i:")) {
    const row = await prisma.review.findFirst({ where: { id, business: { ownerId } }, include: internalInclude });
    return row && fromInternal(row);
  }
  return null;
}

/** Callers must have checked that the review belongs to the signed-in owner. */
export async function updateReview(key: string, data: ReviewFields): Promise<void> {
  const id = key.slice(2);
  if (key.startsWith("g:")) await prisma.externalReview.update({ where: { id }, data });
  else await prisma.review.update({ where: { id }, data });
}
