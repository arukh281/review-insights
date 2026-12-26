"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { readImport } from "@/lib/csvImport";
import { deleteGuest, revealPhone } from "@/lib/guests";
import { syncOwner } from "@/lib/google/sync";
import { processOwner } from "@/lib/pipeline";
import { generateReviewTokenString } from "@/lib/reviewToken";
import { requireUser } from "@/lib/workspace";
import type { ActionResult } from "./reviews";

const refresh = () => revalidatePath("/app", "layout");
const no = (message: string): ActionResult => ({ ok: false, message });
const yes = (message: string): ActionResult => ({ ok: true, message });

async function ownBrand(brandId: string) {
  const user = await requireUser();
  return prisma.business.findFirst({ where: { id: brandId, ownerId: user.id } });
}
async function ownOutlet(outletId: string) {
  const user = await requireUser();
  return prisma.businessLocation.findFirst({ where: { id: outletId, business: { ownerId: user.id } }, include: { business: true } });
}

/** Google review links only, so a guest is never sent anywhere else. */
function googleUrl(raw: string): string | null {
  try {
    const u = new URL(raw.trim());
    const ok = u.protocol === "https:" && (/(^|\.)google\.(com|co\.in)$/.test(u.hostname) || ["g.page", "maps.app.goo.gl", "goo.gl"].includes(u.hostname));
    return ok ? u.toString() : null;
  } catch {
    return null;
  }
}

export async function addBrand(name: string, outletNames: string[]): Promise<ActionResult> {
  const user = await requireUser();
  const clean = name.trim().slice(0, 80);
  if (!clean) return no("Enter the brand name.");
  const outlets = [...new Set(outletNames.map((o) => o.trim().slice(0, 80)).filter(Boolean))].slice(0, 100);
  if (outlets.length === 0) return no("Add at least one outlet.");
  const same = await prisma.business.findFirst({ where: { ownerId: user.id, displayName: { equals: clean, mode: "insensitive" } } });
  if (same) return no("You already have a brand with this name.");
  await prisma.business.create({
    data: {
      ownerId: user.id,
      displayName: clean,
      locations: { create: outlets.map((o, i) => ({ name: o, sortOrder: i })) },
    },
  });
  refresh();
  return yes(`${clean} added.`);
}

export async function updateBrand(brandId: string, data: { name?: string; logoUrl?: string | null; autoReplyGood?: boolean }): Promise<ActionResult> {
  const brand = await ownBrand(brandId);
  if (!brand) return no("Brand not found.");
  const name = data.name?.trim().slice(0, 80);
  if (data.name !== undefined && !name) return no("Enter the brand name.");
  /** Only addresses our own upload route hands out. */
  const logoOk =
    !data.logoUrl || /^(?:\/uploads\/logos\/[\w.-]+|blobp:logos\/[\w.-]+|https:\/\/[\w-]+\.public\.blob\.vercel-storage\.com\/[\w./-]+)$/.test(data.logoUrl);
  if (!logoOk) return no("That logo could not be used.");
  await prisma.business.update({
    where: { id: brand.id },
    data: {
      ...(name ? { displayName: name } : {}),
      ...(data.logoUrl !== undefined ? { logoUrl: data.logoUrl || null } : {}),
      ...(typeof data.autoReplyGood === "boolean" ? { autoReplyGood: data.autoReplyGood } : {}),
    },
  });
  refresh();
  return yes("Saved.");
}

/** Deletes the brand, its outlets, guests and reviews. `confirmName` must match the brand name. */
export async function deleteBrand(brandId: string, confirmName: string): Promise<ActionResult> {
  const brand = await ownBrand(brandId);
  if (!brand) return no("Brand not found.");
  if (confirmName.trim() !== brand.displayName) return no("Type the brand name exactly to delete it.");
  await prisma.$transaction([
    prisma.googleLocation.deleteMany({ where: { outlet: { businessId: brand.id } } }),
    prisma.review.deleteMany({ where: { businessId: brand.id } }),
    prisma.business.delete({ where: { id: brand.id } }),
  ]);
  refresh();
  return yes(`${brand.displayName} deleted.`);
}

export async function addOutlet(brandId: string, name: string): Promise<ActionResult> {
  const brand = await ownBrand(brandId);
  if (!brand) return no("Brand not found.");
  const clean = name.trim().slice(0, 80);
  if (!clean) return no("Enter the outlet name.");
  const existing = await prisma.businessLocation.findMany({ where: { businessId: brand.id } });
  if (existing.some((o) => o.name.toLowerCase() === clean.toLowerCase())) return no("This brand already has an outlet with that name.");
  await prisma.businessLocation.create({ data: { businessId: brand.id, name: clean, sortOrder: existing.length } });
  refresh();
  return yes(`${clean} added.`);
}

export async function updateOutlet(outletId: string, data: { name?: string; googleReviewUrl?: string }): Promise<ActionResult> {
  const outlet = await ownOutlet(outletId);
  if (!outlet) return no("Outlet not found.");
  const name = data.name?.trim().slice(0, 80);
  if (data.name !== undefined && !name) return no("Enter the outlet name.");
  let url: string | null | undefined;
  if (data.googleReviewUrl !== undefined) {
    url = data.googleReviewUrl.trim() ? googleUrl(data.googleReviewUrl) : null;
    if (data.googleReviewUrl.trim() && !url) return no("Paste the Google review link for this outlet. It starts with https://g.page or https://search.google.com.");
  }
  await prisma.businessLocation.update({
    where: { id: outlet.id },
    data: { ...(name ? { name } : {}), ...(url !== undefined ? { googleReviewUrl: url } : {}) },
  });
  refresh();
  return yes("Saved.");
}

/** An outlet that has reviews is never removed, so history cannot be lost by accident. */
export async function removeOutlet(outletId: string): Promise<ActionResult> {
  const outlet = await ownOutlet(outletId);
  if (!outlet) return no("Outlet not found.");
  const [reviews, listings] = await Promise.all([
    prisma.review.count({ where: { businessLocationId: outlet.id } }),
    prisma.googleLocation.count({ where: { businessLocationId: outlet.id } }),
  ]);
  if (reviews > 0 || listings > 0) return no("This outlet has reviews or a Google listing, so it cannot be removed.");
  await prisma.businessLocation.delete({ where: { id: outlet.id } });
  refresh();
  return yes(`${outlet.name} removed.`);
}

/** Moves a Google listing, with its reviews, to another outlet. */
export async function moveListing(listingId: string, outletId: string): Promise<ActionResult> {
  const user = await requireUser();
  const [listing, outlet] = await Promise.all([
    prisma.googleLocation.findFirst({ where: { id: listingId, link: { ownerId: user.id } } }),
    ownOutlet(outletId),
  ]);
  if (!listing || !outlet) return no("Listing or outlet not found.");
  await prisma.googleLocation.update({ where: { id: listing.id }, data: { businessLocationId: outlet.id } });
  refresh();
  return yes(`Moved to ${outlet.business.displayName}, ${outlet.name}.`);
}

/** Returns the guest link token for a brand, making one if needed. `replace` stops the old link working. */
export async function guestLink(brandId: string, replace = false): Promise<{ ok: true; token: string } | { ok: false; message: string }> {
  const brand = await ownBrand(brandId);
  if (!brand) return { ok: false, message: "Brand not found." };
  const active = { businessId: brand.id, revokedAt: null, OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] };
  if (replace) await prisma.reviewToken.updateMany({ where: active, data: { revokedAt: new Date() } });
  const row =
    (replace ? null : await prisma.reviewToken.findFirst({ where: active, orderBy: { createdAt: "desc" } })) ??
    (await prisma.reviewToken.create({ data: { businessId: brand.id, token: generateReviewTokenString() } }));
  if (replace) refresh();
  return { ok: true, token: row.token };
}

/** One round of sync and reading. The page calls it again while `more` is true. */
export async function syncNow(): Promise<ActionResult & { more?: boolean }> {
  const user = await requireUser();
  if (user.isDemo) return { ok: true, message: "This is a demo with example reviews, so there is nothing to bring in." };
  try {
    const sync = await syncOwner(user.id, 25_000);
    const read = await processOwner(user.id, 25_000);
    refresh();
    if (sync.error) return { ok: false, message: sync.error };
    const more = !sync.done || (read.left > 0 && read.read > 0);
    return {
      ok: true,
      more,
      message: `${sync.fresh} new ${sync.fresh === 1 ? "review" : "reviews"}, ${read.read} read${read.left ? `, ${read.left} still to read` : ""}.`,
    };
  } catch (err) {
    console.error("Sync failed", err);
    return no("The sync stopped. Try again in a few minutes.");
  }
}

/** Forgets the Google sign-in and removes the reviews that came from it. */
export async function disconnectGoogle(): Promise<ActionResult> {
  const user = await requireUser();
  if (user.isDemo) return no("The demo account cannot be disconnected.");
  await prisma.googleAccountLink.deleteMany({ where: { ownerId: user.id } });
  refresh();
  return yes("Google disconnected. The reviews it brought in were removed from this app, not from Google.");
}

export async function importReviews(csv: string, fallback: { brand: string; outlet: string }): Promise<ActionResult & { problems?: string[] }> {
  const user = await requireUser();
  if (csv.length > 5_000_000) return no("The file is too big. Split it into files under 5 MB.");
  const { rows, problems } = readImport(csv, fallback, user.id);
  if (rows.length === 0) return { ok: false, message: "Nothing was imported.", problems: problems.slice(0, 8) };

  const brands = await prisma.business.findMany({ where: { ownerId: user.id }, include: { locations: true } });
  const outletIds = new Map<string, { brandId: string; outletId: string }>();
  for (const row of rows) {
    const id = `${row.brand}\u0001${row.outlet}`.toLowerCase();
    if (outletIds.has(id)) continue;
    let brand = brands.find((b) => b.displayName.toLowerCase() === row.brand.toLowerCase());
    if (!brand) {
      brand = await prisma.business.create({ data: { ownerId: user.id, displayName: row.brand.slice(0, 80) }, include: { locations: true } });
      brands.push(brand);
    }
    let outlet = brand.locations.find((l) => l.name.toLowerCase() === row.outlet.toLowerCase());
    if (!outlet) {
      outlet = await prisma.businessLocation.create({ data: { businessId: brand.id, name: row.outlet.slice(0, 80), sortOrder: brand.locations.length } });
      brand.locations.push(outlet);
    }
    outletIds.set(id, { brandId: brand.id, outletId: outlet.id });
  }
  const { count } = await prisma.review.createMany({
    skipDuplicates: true,
    data: rows.map((r) => {
      const ids = outletIds.get(`${r.brand}\u0001${r.outlet}`.toLowerCase())!;
      return {
        rating: r.rating, userReview: r.text, reviewerName: r.name, createdAt: r.date, importKey: r.key, source: "import",
        businessId: ids.brandId, businessLocationId: ids.outletId, aiResponse: "", aiSummary: "", aiActions: "",
      };
    }),
  });
  await processOwner(user.id, 30_000).catch((err) => console.error("Reading after import failed", err));
  refresh();
  const already = rows.length - count;
  return {
    ok: true,
    message: `${count} ${count === 1 ? "review" : "reviews"} added.${already ? ` ${already} were already here.` : ""}`,
    problems: problems.slice(0, 8),
  };
}

export async function showPhone(guestId: string): Promise<string | null> {
  const user = await requireUser();
  return revealPhone(user.id, guestId);
}

export async function removeGuest(guestId: string): Promise<ActionResult> {
  const user = await requireUser();
  const done = await deleteGuest(user.id, guestId);
  refresh();
  return done ? yes("Guest deleted. Their stars still count, without their name or words.") : no("Guest not found.");
}
