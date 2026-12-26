/** Guests who left a phone number. Numbers are encrypted; a keyed hash finds repeat visits. */
import { createHmac } from "crypto";
import { prisma } from "@/lib/prisma";
import { decryptToken, encryptToken } from "@/lib/googleAuth";

export function consentText(brand: string): string {
  return `${brand} may save my number and send me offers. I can ask them to delete it at any time.`;
}

/** Indian mobile numbers, with or without +91. Other countries need the + and country code. */
export function normalizePhone(raw: string): string | null {
  const s = raw.replace(/[\s().-]/g, "");
  const indian = s.replace(/^(?:\+?91|0)(?=[6-9]\d{9}$)/, "");
  if (/^[6-9]\d{9}$/.test(indian)) return `+91${indian}`;
  return /^\+[1-9]\d{7,14}$/.test(s) ? s : null;
}

export function keyedHash(value: string): string {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) throw new Error("SESSION_SECRET must be at least 32 characters");
  return createHmac("sha256", secret).update(value).digest("hex");
}

/** The demo account is shared, so a visitor's real number is never kept there. */
export const DEMO_PHONE = "+91 90000 00000";

export async function saveGuest(input: { businessId: string; brand: string; phone: string; name: string | null; isDemo?: boolean }) {
  const phoneHash = keyedHash(`${input.businessId}:${input.phone}`);
  const now = new Date();
  return prisma.guest.upsert({
    where: { businessId_phoneHash: { businessId: input.businessId, phoneHash } },
    create: {
      businessId: input.businessId, phoneHash, phoneEncrypted: encryptToken(input.isDemo ? DEMO_PHONE : input.phone),
      phoneLast4: input.phone.slice(-4), name: input.name, consentText: consentText(input.brand), consentAt: now,
    },
    update: { consentText: consentText(input.brand), consentAt: now, ...(input.name ? { name: input.name } : {}) },
  });
}

export type GuestRow = {
  id: string; name: string | null; phoneLast4: string; brandName: string; consentAt: Date;
  visits: Array<{ key: string; rating: number; text: string; time: Date; outletName: string }>;
  /** Last visit scored lower than the one before. */
  slipping: boolean;
};

/** Repeat guests first, then the most recent. `search` is a name, or a full phone number. */
export async function listGuests(ownerId: string, search?: string): Promise<GuestRow[]> {
  const phone = search ? normalizePhone(search) : null;
  const brands = await prisma.business.findMany({ where: { ownerId }, select: { id: true } });
  const rows = await prisma.guest.findMany({
    where: {
      business: { ownerId },
      ...(phone
        ? { phoneHash: { in: brands.map((b) => keyedHash(`${b.id}:${phone}`)) } }
        : search
          ? { OR: [{ name: { contains: search, mode: "insensitive" } }, { phoneLast4: search }] }
          : {}),
    },
    include: {
      business: { select: { displayName: true } },
      reviews: { orderBy: { createdAt: "desc" }, include: { businessLocation: { select: { name: true } } } },
    },
    take: 300,
    orderBy: { updatedAt: "desc" },
  });
  return rows
    .map((g) => ({
      id: g.id, name: g.name, phoneLast4: g.phoneLast4, brandName: g.business.displayName, consentAt: g.consentAt,
      visits: g.reviews.map((r) => ({
        key: `i:${r.id}`, rating: r.rating, text: r.userReview, time: r.createdAt, outletName: r.businessLocation?.name ?? "",
      })),
      slipping: g.reviews.length > 1 && g.reviews[0].rating < g.reviews[1].rating && g.reviews[0].rating <= 3,
    }))
    .sort((a, b) => Number(b.slipping) - Number(a.slipping) || b.visits.length - a.visits.length);
}

export async function revealPhone(ownerId: string, guestId: string): Promise<string | null> {
  const g = await prisma.guest.findFirst({ where: { id: guestId, business: { ownerId } } });
  return g ? decryptToken(g.phoneEncrypted) : null;
}

/** Removes the number and name, and the words the guest wrote. Star ratings stay, without a name. */
export async function deleteGuest(ownerId: string, guestId: string): Promise<boolean> {
  const g = await prisma.guest.findFirst({ where: { id: guestId, business: { ownerId } }, include: { reviews: { select: { id: true } } } });
  if (!g) return false;
  await prisma.$transaction([
    prisma.alert.deleteMany({ where: { dedupeKey: { in: g.reviews.map((r) => `serious:i:${r.id}`) } } }),
    prisma.review.updateMany({
      where: { guestId },
      data: {
        userReview: "", reviewerName: null, guestId: null, topics: [], topicsSource: "ai", mood: null, seriousReasons: [],
        aiSummary: "", aiResponse: "", replyDraft: null, replyText: null, replyState: "skipped", ipHash: null,
      },
    }),
    prisma.guest.delete({ where: { id: guestId } }),
  ]);
  return true;
}
