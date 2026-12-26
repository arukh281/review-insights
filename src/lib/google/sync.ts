/** Brings Google listings and reviews in. Safe to stop and carry on later. */
import { prisma } from "@/lib/prisma";
import { getValidAccessToken } from "@/lib/googleAuth";
import { GoogleApiError, listListings, listReviewPage, type GoogleReview } from "@/lib/google/api";

const simple = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** Puts each new Google listing under a brand and outlet. The owner can move it later in Settings. */
export async function matchListingsToOutlets(ownerId: string): Promise<void> {
  const listings = await prisma.googleLocation.findMany({
    where: { link: { ownerId }, businessLocationId: null },
    orderBy: { createdAt: "asc" },
  });
  for (const listing of listings) {
    /** "The Pizza Place - Indiranagar" → brand "The Pizza Place", outlet "Indiranagar" */
    const [head, ...rest] = listing.locationTitle.split(/\s+[-–|]\s+|,\s+/);
    const area = rest.join(", ").trim();
    const brands = await prisma.business.findMany({ where: { ownerId }, include: { locations: true } });
    const brand =
      brands.find((b) => simple(listing.locationTitle).startsWith(simple(b.displayName))) ??
      (await prisma.business.create({ data: { ownerId, displayName: head.trim() }, include: { locations: true } }));
    const name = area || listing.address?.split(", ").slice(-2, -1)[0] || listing.address || "Main outlet";
    const taken = await prisma.googleLocation.findMany({
      where: { link: { ownerId }, businessLocationId: { not: null } },
      select: { businessLocationId: true },
    });
    const used = new Set(taken.map((t) => t.businessLocationId));
    const outlet =
      brand.locations.find((l) => simple(l.name) === simple(name) && !used.has(l.id)) ??
      (await prisma.businessLocation.create({
        data: { businessId: brand.id, name, sortOrder: brand.locations.length },
      }));
    await prisma.$transaction([
      prisma.googleLocation.update({ where: { id: listing.id }, data: { businessLocationId: outlet.id } }),
      ...(listing.reviewUrl && !outlet.googleReviewUrl
        ? [prisma.businessLocation.update({ where: { id: outlet.id }, data: { googleReviewUrl: listing.reviewUrl } })]
        : []),
    ]);
  }
}

export async function syncListings(linkId: string): Promise<number> {
  const accessToken = await getValidAccessToken(linkId);
  const listings = await listListings(accessToken);
  for (const l of listings) {
    const fields = {
      accountName: l.accountName,
      locationTitle: l.title,
      address: l.address ?? l.area,
      reviewUrl: l.reviewUrl,
    };
    await prisma.googleLocation.upsert({
      where: { linkId_locationName: { linkId, locationName: l.locationName } },
      create: { linkId, locationName: l.locationName, ...fields },
      update: fields,
    });
  }
  const { ownerId } = await prisma.googleAccountLink.findUniqueOrThrow({ where: { id: linkId } });
  await matchListingsToOutlets(ownerId);
  return listings.length;
}

/** Saves reviews. A changed review loses its old reading so it is read again. */
export async function saveGoogleReviews(locationId: string, reviews: GoogleReview[]): Promise<number> {
  if (reviews.length === 0) return 0;
  const existing = new Map(
    (
      await prisma.externalReview.findMany({
        where: { locationId, platform: "GOOGLE", externalReviewId: { in: reviews.map((r) => r.reviewId) } },
        select: { externalReviewId: true, comment: true, rating: true, replyState: true },
      })
    ).map((r) => [r.externalReviewId, r])
  );
  let fresh = 0;
  const writes = reviews.map((r) => {
    const old = existing.get(r.reviewId);
    if (!old) fresh++;
    const changed = old !== undefined && (old.comment !== r.comment || old.rating !== r.rating);
    const data = {
      rating: r.rating,
      comment: r.comment,
      reviewerName: r.reviewerName,
      createTime: r.createTime,
      updateTime: r.updateTime,
      replyText: r.replyText,
      replyUpdateTime: r.replyUpdateTime,
      ...(r.replyText
        ? { replyState: "posted" }
        : changed || old?.replyState === "posted"
          ? { replyState: "none", replyDraft: null }
          : {}),
    };
    return prisma.externalReview.upsert({
      where: {
        platform_externalReviewId_locationId: { platform: "GOOGLE", externalReviewId: r.reviewId, locationId },
      },
      create: { platform: "GOOGLE", externalReviewId: r.reviewId, locationId, ...data },
      update: { ...data, ...(changed ? { topicsSource: null, mood: null, seriousReasons: [] } : {}) },
    });
  });
  await prisma.$transaction(writes);
  return fresh;
}

type Listing = {
  id: string;
  locationName: string;
  backfillToken: string | null;
  backfilledAt: Date | null;
  newestUpdateAt: Date | null;
};

/** Returns how many new reviews came in, and whether this listing is up to date. */
async function syncListingReviews(accessToken: string, listing: Listing, deadline: number) {
  const { id, locationName } = listing;
  let fresh = 0;

  if (!listing.backfilledAt) {
    let token = listing.backfillToken;
    for (;;) {
      if (Date.now() > deadline) return { fresh, done: false };
      let page;
      try {
        page = await listReviewPage(accessToken, locationName, token);
      } catch (err) {
        /** An old page marker can expire: start this listing again. Saved reviews stay. */
        if (token && err instanceof GoogleApiError && err.status === 400) {
          token = null;
          continue;
        }
        throw err;
      }
      fresh += await saveGoogleReviews(id, page.reviews);
      const first = token === null ? page.reviews[0]?.updateTime : undefined;
      token = page.nextPageToken;
      await prisma.googleLocation.update({
        where: { id },
        data: {
          backfillToken: token,
          ...(first ? { newestUpdateAt: first } : {}),
          ...(token ? {} : { backfilledAt: new Date() }),
        },
      });
      if (!token) break;
    }
    return { fresh, done: true };
  }

  /** Up to date before: read newest first until we reach something already seen. */
  const seenUntil = listing.newestUpdateAt?.getTime() ?? 0;
  let newest: Date | null = null;
  let token: string | null = null;
  do {
    if (Date.now() > deadline) return { fresh, done: false };
    const page = await listReviewPage(accessToken, locationName, token);
    newest ??= page.reviews[0]?.updateTime ?? null;
    const changed = page.reviews.filter((r) => r.updateTime.getTime() >= seenUntil);
    fresh += await saveGoogleReviews(id, changed);
    token = changed.length === page.reviews.length ? page.nextPageToken : null;
  } while (token);
  if (newest) await prisma.googleLocation.update({ where: { id }, data: { newestUpdateAt: newest } });
  return { fresh, done: true };
}

export type SyncResult = { listings: number; fresh: number; done: boolean; error: string | null };

export async function syncOwner(ownerId: string, budgetMs = 45_000): Promise<SyncResult> {
  const deadline = Date.now() + budgetMs;
  const result: SyncResult = { listings: 0, fresh: 0, done: true, error: null };
  const links = await prisma.googleAccountLink.findMany({ where: { ownerId, owner: { isDemo: false } } });
  for (const link of links) {
    let error: string | null = null;
    let linkDone = true;
    try {
      result.listings += await syncListings(link.id);
      const accessToken = await getValidAccessToken(link.id);
      const listings = await prisma.googleLocation.findMany({ where: { linkId: link.id } });
      for (const listing of listings) {
        try {
          const { fresh, done } = await syncListingReviews(accessToken, listing, deadline);
          result.fresh += fresh;
          linkDone &&= done;
        } catch (err) {
          /** One broken listing must not stop the others. */
          linkDone = false;
          error = `${listing.locationTitle}: ${err instanceof Error ? err.message : "could not be read"}`;
        }
      }
    } catch (err) {
      linkDone = false;
      error = err instanceof Error ? err.message : "Google could not be reached.";
    }
    await prisma.googleAccountLink.update({
      where: { id: link.id },
      data: { lastSyncError: error, ...(linkDone ? { lastSyncedAt: new Date() } : {}) },
    });
    result.done &&= linkDone;
    result.error ??= error;
  }
  return result;
}
