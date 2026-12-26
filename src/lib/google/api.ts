/** Google Business Profile calls. Needs Google to approve API access for the project first. */
const ACCOUNTS = "https://mybusinessaccountmanagement.googleapis.com/v1";
const LOCATIONS = "https://mybusinessbusinessinformation.googleapis.com/v1";
const REVIEWS = "https://mybusiness.googleapis.com/v4";

export type GoogleReview = {
  reviewId: string;
  rating: number;
  comment: string | null;
  reviewerName: string | null;
  createTime: Date;
  updateTime: Date;
  replyText: string | null;
  replyUpdateTime: Date | null;
};

export type GoogleListing = {
  accountName: string;
  /** accounts/1/locations/2 */
  locationName: string;
  title: string;
  address: string | null;
  area: string | null;
  reviewUrl: string | null;
};

export class GoogleApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

async function call<T>(url: string, accessToken: string, init?: RequestInit): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, {
      ...init,
      headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
      signal: AbortSignal.timeout(30_000),
    });
    if (res.ok) return (await res.json()) as T;
    if ((res.status === 429 || res.status >= 500) && attempt < 2) {
      await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
      continue;
    }
    const detail = (await res.text()).slice(0, 400);
    console.error("Google call failed", res.status, new URL(url).pathname, detail);
    const message =
      res.status === 401
        ? "Google sign-in has expired. Connect Google again."
        : res.status === 403
          ? "Google has not allowed this yet. Check that API access is approved and that this account manages the listing."
          : res.status === 429
            ? "Google asked us to slow down, or API access is not approved yet. We will try again later."
            : `Google returned an error (${res.status}).`;
    throw new GoogleApiError(message, res.status);
  }
}

const STARS: Record<string, number> = { ONE: 1, TWO: 2, THREE: 3, FOUR: 4, FIVE: 5 };
export function starsFromGoogle(raw: unknown): number | null {
  if (typeof raw === "string") return STARS[raw] ?? null;
  return typeof raw === "number" && raw >= 1 && raw <= 5 ? raw : null;
}

const date = (raw: unknown): Date | null => {
  const d = typeof raw === "string" ? new Date(raw) : null;
  return d && !Number.isNaN(d.getTime()) ? d : null;
};

type RawReview = {
  name?: string;
  reviewId?: string;
  reviewer?: { displayName?: string; isAnonymous?: boolean };
  starRating?: string;
  comment?: string;
  createTime?: string;
  updateTime?: string;
  reviewReply?: { comment?: string; updateTime?: string };
};

export function parseGoogleReview(r: RawReview): GoogleReview | null {
  const reviewId = r.reviewId ?? r.name?.split("/").pop();
  const rating = starsFromGoogle(r.starRating);
  const createTime = date(r.createTime);
  if (!reviewId || rating === null || !createTime) return null;
  return {
    reviewId,
    rating,
    comment: r.comment?.trim() || null,
    reviewerName: r.reviewer?.isAnonymous ? null : r.reviewer?.displayName ?? null,
    createTime,
    updateTime: date(r.updateTime) ?? createTime,
    replyText: r.reviewReply?.comment ?? null,
    replyUpdateTime: date(r.reviewReply?.updateTime),
  };
}

type RawLocation = {
  name?: string;
  title?: string;
  storefrontAddress?: { addressLines?: string[]; sublocality?: string; locality?: string };
  metadata?: { newReviewUri?: string };
};

export function parseGoogleListing(accountName: string, l: RawLocation): GoogleListing | null {
  if (!l.name) return null;
  const a = l.storefrontAddress;
  return {
    accountName,
    locationName: `${accountName}/${l.name}`,
    title: l.title?.trim() || "Untitled listing",
    address: [...(a?.addressLines ?? []), a?.sublocality, a?.locality].filter(Boolean).join(", ") || null,
    area: a?.sublocality || a?.locality || null,
    reviewUrl: l.metadata?.newReviewUri ?? null,
  };
}

export async function listListings(accessToken: string): Promise<GoogleListing[]> {
  const out: GoogleListing[] = [];
  let accountPage = "";
  do {
    const accounts = await call<{ accounts?: { name?: string }[]; nextPageToken?: string }>(
      `${ACCOUNTS}/accounts?${new URLSearchParams({ pageSize: "20", ...(accountPage && { pageToken: accountPage }) })}`,
      accessToken
    );
    for (const { name } of accounts.accounts ?? []) {
      if (!name) continue;
      let page = "";
      do {
        const query = new URLSearchParams({
          readMask: "name,title,storefrontAddress,metadata",
          pageSize: "100",
          ...(page && { pageToken: page }),
        });
        const res = await call<{ locations?: RawLocation[]; nextPageToken?: string }>(
          `${LOCATIONS}/${name}/locations?${query}`,
          accessToken
        );
        for (const l of res.locations ?? []) {
          const listing = parseGoogleListing(name, l);
          if (listing) out.push(listing);
        }
        page = res.nextPageToken ?? "";
      } while (page);
    }
    accountPage = accounts.nextPageToken ?? "";
  } while (accountPage);
  return out;
}

/** One page of reviews, most recently changed first. */
export async function listReviewPage(accessToken: string, locationName: string, pageToken?: string | null) {
  const query = new URLSearchParams({
    pageSize: "50",
    orderBy: "updateTime desc",
    ...(pageToken && { pageToken }),
  });
  const res = await call<{ reviews?: RawReview[]; nextPageToken?: string }>(
    `${REVIEWS}/${locationName}/reviews?${query}`,
    accessToken
  );
  return {
    reviews: (res.reviews ?? []).map(parseGoogleReview).filter((r): r is GoogleReview => r !== null),
    nextPageToken: res.nextPageToken || null,
  };
}

export async function putReply(accessToken: string, locationName: string, reviewId: string, comment: string) {
  await call(`${REVIEWS}/${locationName}/reviews/${encodeURIComponent(reviewId)}/reply`, accessToken, {
    method: "PUT",
    body: JSON.stringify({ comment }),
  });
}
