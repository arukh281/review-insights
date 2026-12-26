"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { postReply, MAX_REPLY } from "@/lib/replies";
import { draftReply, plainReply } from "@/lib/replyWriter";
import { getReview, updateReview } from "@/lib/reviewStore";
import { requireUser } from "@/lib/workspace";

export type ActionResult = { ok: true; message: string; text?: string } | { ok: false; message: string };
const fail = (err: unknown): ActionResult => ({
  ok: false,
  message: err instanceof Error ? err.message : "Something went wrong. Try again.",
});

/** Approve: sends the reply to Google, or records that a guest-form review was answered. */
export async function approveReply(key: string, text: string): Promise<ActionResult> {
  const user = await requireUser();
  try {
    const { sentToGoogle } = await postReply(user.id, key, text);
    revalidatePath("/app", "layout");
    return {
      ok: true,
      message: sentToGoogle
        ? "Reply posted on Google."
        : key.startsWith("g:")
          ? "Marked as posted. This is a demo, so nothing went to Google."
          : "Marked as answered.",
    };
  } catch (err) {
    return fail(err);
  }
}

export async function saveDraft(key: string, text: string): Promise<ActionResult> {
  const user = await requireUser();
  const review = await getReview(user.id, key);
  if (!review) return { ok: false, message: "This review was not found." };
  if (review.replyState === "posted") return { ok: false, message: "This reply is already posted." };
  await updateReview(key, {
    replyDraft: text.trim().slice(0, MAX_REPLY) || null,
    replyState: review.serious.length > 0 ? "held" : "draft",
  });
  revalidatePath("/app/reviews");
  return { ok: true, message: "Draft saved." };
}

/** Writes a new draft and returns it. Nothing is sent. */
export async function redraftReply(key: string): Promise<ActionResult> {
  const user = await requireUser();
  const review = await getReview(user.id, key);
  if (!review) return { ok: false, message: "This review was not found." };
  const input = {
    rating: review.rating, comment: review.text, reviewerName: review.reviewerName,
    brand: review.brandName, topics: review.topics, serious: review.serious,
  };
  const text = user.isDemo ? plainReply(input) : await draftReply(input);
  await updateReview(key, { replyDraft: text, replyState: review.serious.length > 0 ? "held" : "draft" });
  revalidatePath("/app/reviews");
  return { ok: true, message: "New draft ready.", text };
}

export async function skipReply(key: string): Promise<ActionResult> {
  const user = await requireUser();
  const review = await getReview(user.id, key);
  if (!review) return { ok: false, message: "This review was not found." };
  if (review.replyState === "posted") return { ok: false, message: "This reply is already posted." };
  await updateReview(key, { replyState: "skipped" });
  revalidatePath("/app", "layout");
  return { ok: true, message: "Marked as no reply needed." };
}

export async function markAlertsRead(): Promise<void> {
  const user = await requireUser();
  await prisma.alert.updateMany({ where: { ownerId: user.id, readAt: null }, data: { readAt: new Date() } });
  revalidatePath("/app", "layout");
}
