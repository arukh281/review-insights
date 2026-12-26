"use server";

import { headers } from "next/headers";
import { after } from "next/server";
import { prisma } from "@/lib/prisma";
import { brandForToken } from "@/lib/guestForm";
import { keyedHash, normalizePhone, saveGuest } from "@/lib/guests";
import { processOwner } from "@/lib/pipeline";

export type GuestInput = {
  token: string; outletId: string; rating: number; text: string;
  name?: string; phone?: string; consent?: boolean;
};
export type GuestResult =
  | { ok: true; googleReviewUrl: string | null; visits: number }
  | { ok: false; message: string; field?: "rating" | "phone" | "consent" };

const PER_HOUR_PER_NETWORK = 30;
const PER_MINUTE_PER_BRAND = 40;

/** Saves the visit first. Reading and drafting happen afterwards, so a slow AI can never lose a review. */
export async function submitGuestReview(input: GuestInput): Promise<GuestResult> {
  const brand = await brandForToken(String(input.token ?? ""));
  if (!brand) return { ok: false, message: "This link has stopped working. Please ask the staff for a new one." };
  const outlet = brand.outlets.find((o) => o.id === input.outletId);
  if (!outlet) return { ok: false, message: "Please choose the outlet you visited." };
  if (!Number.isInteger(input.rating) || input.rating < 1 || input.rating > 5) {
    return { ok: false, message: "Tap a star to rate your visit.", field: "rating" };
  }
  const text = String(input.text ?? "").trim().slice(0, 2000);
  const name = String(input.name ?? "").trim().slice(0, 60) || null;

  let phone: string | null = null;
  if (input.phone?.trim()) {
    phone = normalizePhone(input.phone);
    if (!phone) return { ok: false, message: "Check the phone number.", field: "phone" };
    if (input.consent !== true) return { ok: false, message: "Tick the box so we may save your number, or leave the number out.", field: "consent" };
  }

  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim();
  /** Stored as a keyed hash, only to slow down spam. */
  const ipHash = ip ? keyedHash(`ip:${ip}`) : null;
  const [fromNetwork, fromBrand] = await Promise.all([
    ipHash ? prisma.review.count({ where: { ipHash, createdAt: { gte: new Date(Date.now() - 3_600_000) } } }) : 0,
    prisma.review.count({ where: { businessId: brand.id, source: "qr", createdAt: { gte: new Date(Date.now() - 60_000) } } }),
  ]);
  if (fromNetwork >= PER_HOUR_PER_NETWORK || fromBrand >= PER_MINUTE_PER_BRAND) {
    return { ok: false, message: "Too many reviews are coming in right now. Please try again in a few minutes." };
  }

  const guest = phone ? await saveGuest({ businessId: brand.id, brand: brand.name, phone, name, isDemo: brand.isDemo }) : null;
  await prisma.review.create({
    data: {
      rating: input.rating, userReview: text, reviewerName: name, guestId: guest?.id ?? null, ipHash, source: "qr",
      businessId: brand.id, businessLocationId: outlet.id, aiResponse: "", aiSummary: "", aiActions: "",
    },
  });
  after(() => processOwner(brand.ownerId, 20_000).catch((err) => console.error("Reading a guest review failed", err)));

  const visits = guest ? await prisma.review.count({ where: { guestId: guest.id } }) : 1;
  return { ok: true, googleReviewUrl: outlet.googleReviewUrl, visits };
}
