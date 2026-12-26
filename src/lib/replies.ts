/** Sending a reply. Everything that can reach Google goes through postReply. */
import { prisma } from "@/lib/prisma";
import { getValidAccessToken } from "@/lib/googleAuth";
import { putReply } from "@/lib/google/api";
import { getReview, updateReview, type StoredReview } from "@/lib/reviewStore";

export const MAX_REPLY = 4000;

/**
 * Google reviews: posts the reply publicly. Guest-form and uploaded reviews: there is nowhere
 * to post, so this only records that someone answered the guest.
 */
export async function postReply(ownerId: string, key: string, text: string): Promise<{ sentToGoogle: boolean }> {
  const reply = text.trim();
  if (!reply) throw new Error("Write a reply first.");
  if (reply.length > MAX_REPLY) throw new Error("This reply is too long for Google.");
  const review = await getReview(ownerId, key);
  if (!review) throw new Error("This review was not found.");

  let sentToGoogle = false;
  if (key.startsWith("g:")) {
    const row = await prisma.externalReview.findFirstOrThrow({
      where: { id: key.slice(2), location: { link: { ownerId } } },
      include: { location: { include: { link: { include: { owner: { select: { isDemo: true } } } } } } },
    });
    if (!row.location.link.owner.isDemo) {
      const token = await getValidAccessToken(row.location.linkId);
      await putReply(token, row.location.locationName, row.externalReviewId, reply);
      sentToGoogle = true;
    }
  }
  await updateReview(key, { replyState: "posted", replyText: reply, replyUpdateTime: new Date(), replyDraft: null });
  return { sentToGoogle };
}

/** Only happy Google reviews with words, no complaint and nothing serious may be answered on their own. */
export function canAutoReply(r: Pick<StoredReview, "source" | "rating" | "serious" | "topics" | "topicsSource" | "text" | "mood">) {
  return (
    r.source === "google" &&
    r.rating >= 4 &&
    r.text.trim().length > 0 &&
    r.topicsSource === "ai" &&
    r.serious.length === 0 &&
    r.mood !== "angry" &&
    r.mood !== "let down" &&
    !r.topics.some((t) => t.kind === "complaint")
  );
}
