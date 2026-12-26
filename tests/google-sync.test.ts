// Runs the real import code against a pretend Google and a separate test database.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { prisma } from "@/lib/prisma";
import { encryptToken } from "@/lib/googleAuth";
import { syncOwner } from "@/lib/google/sync";
import { deleteGuest, listGuests, saveGuest } from "@/lib/guests";
import { getOverview } from "@/lib/insights";
import { processOwner } from "@/lib/pipeline";
import { postReply } from "@/lib/replies";
import { findReviews, getReview } from "@/lib/reviewStore";
import { brandsFor } from "@/lib/workspace";

if (!process.env.DATABASE_URL?.includes("guestwhat_test")) throw new Error("These tests wipe data. Use the guestwhat_test database.");
delete process.env.OPENROUTER_API_KEY;

type Raw = Record<string, unknown>;
const minutes = (n: number) => new Date(Date.now() - n * 60_000).toISOString();
const raw = (id: string, stars: string, comment: string, ago: number): Raw => ({ reviewId: id, starRating: stars, comment, createTime: minutes(ago), updateTime: minutes(ago), reviewer: { displayName: "Guest" } });
let koramangala: Raw[] = [];
const sent: Array<{ url: string; body: string }> = [];
let brokenListing = false;
let ownerId = "";
let otherId = "";

const realFetch = globalThis.fetch;
before(async () => {
  await prisma.user.deleteMany({});
  ownerId = (await prisma.user.create({ data: { googleSub: "t1" } })).id;
  otherId = (await prisma.user.create({ data: { googleSub: "t2" } })).id;
  await prisma.googleAccountLink.create({ data: { ownerId, accessToken: encryptToken("tok"), refreshToken: encryptToken("r"), tokenExpiry: new Date(Date.now() + 3_600_000), scope: "" } });
  koramangala = Array.from({ length: 120 }, (_, i) => raw(`k${i}`, i % 10 === 0 ? "TWO" : "FIVE", i % 10 === 0 ? "They sent the wrong order" : "Great pizza", 60 + i * 60));
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input));
    assert.equal(new Headers(init?.headers).get("authorization"), "Bearer tok");
    const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
    if (url.hostname === "mybusinessaccountmanagement.googleapis.com") return json({ accounts: [{ name: "accounts/1" }] });
    if (url.hostname === "mybusinessbusinessinformation.googleapis.com") {
      assert.equal(url.pathname, "/v1/accounts/1/locations");
      return json({ locations: [
        { name: "locations/10", title: "Slice Co - Koramangala", metadata: { newReviewUri: "https://search.google.com/local/writereview?placeid=x" } },
        { name: "locations/11", title: "Slice Co - Whitefield" },
        { name: "locations/12", title: "Bun Co", storefrontAddress: { sublocality: "HSR Layout", locality: "Bengaluru" } },
      ] });
    }
    if (init?.method === "PUT") { sent.push({ url: url.pathname, body: String(init.body) }); return json({}); }
    if (url.pathname === "/v4/accounts/1/locations/10/reviews") {
      const at = Number(url.searchParams.get("pageToken") ?? 0);
      return json({ reviews: koramangala.slice(at, at + 50), ...(at + 50 < koramangala.length ? { nextPageToken: String(at + 50) } : {}) });
    }
    if (url.pathname === "/v4/accounts/1/locations/11/reviews") return brokenListing ? json({ error: "no" }, 403) : json({ reviews: [raw("w1", "FIVE", "Lovely", 30)] });
    if (url.pathname === "/v4/accounts/1/locations/12/reviews") return json({});
    throw new Error(`Unexpected address ${url}`);
  }) as typeof fetch;
});
after(async () => { globalThis.fetch = realFetch; await prisma.user.deleteMany({}); await prisma.$disconnect(); });

test("first import brings in every page and sorts listings into brands", async () => {
  const r = await syncOwner(ownerId);
  assert.deepEqual([r.listings, r.fresh, r.done, r.error], [3, 121, true, null]);
  const brands = await brandsFor(ownerId);
  assert.deepEqual(brands.map((b) => [b.name, b.outlets.map((o) => o.name)]), [["Slice Co", ["Koramangala", "Whitefield"]], ["Bun Co", ["HSR Layout"]]]);
  assert.match(brands[0].outlets[0].googleReviewUrl ?? "", /writereview/);
});

test("a second sync adds only what is new, and re-reads an edited review", async () => {
  await processOwner(ownerId);
  koramangala = [raw("new", "ONE", "Wrong order again", 1), { ...raw("k5", "ONE", "They sent the wrong order twice", 360), updateTime: minutes(2) }, ...koramangala.filter((x) => x.reviewId !== "k5")];
  const r = await syncOwner(ownerId);
  assert.equal(r.fresh, 1);
  const edited = (await findReviews({ ownerId, search: "wrong order twice" }))[0];
  assert.equal(edited.rating, 1);
  assert.equal(edited.topicsSource, null);
  assert.equal((await findReviews({ ownerId })).length, 122);
});

test("reviews are read, scored and drafted even with no AI key", async () => {
  await processOwner(ownerId);
  const reviews = await findReviews({ ownerId });
  assert.ok(reviews.every((r) => r.topicsSource === "rules" && r.replyState === "draft" && r.replyDraft));
  const outlets = (await brandsFor(ownerId)).flatMap((b) => b.outlets);
  const { fixes } = await getOverview(ownerId, outlets, { days: 30 });
  assert.equal(fixes[0].label, "Orders");
  assert.equal(fixes[0].outletName, "Koramangala");
});

test("a reply goes to the right Google address, and only for the owner", async () => {
  const review = (await findReviews({ ownerId, search: "Wrong order again" }))[0];
  assert.equal(await getReview(otherId, review.key), null);
  await assert.rejects(postReply(otherId, review.key, "Hello there"));
  assert.equal(sent.length, 0);
  assert.deepEqual(await postReply(ownerId, review.key, "We are sorry."), { sentToGoogle: true });
  assert.deepEqual(sent, [{ url: "/v4/accounts/1/locations/10/reviews/new/reply", body: '{"comment":"We are sorry."}' }]);
  assert.equal((await getReview(ownerId, review.key))?.replyState, "posted");
});

test("one broken listing does not stop the rest", async () => {
  brokenListing = true;
  koramangala = [raw("newer", "FIVE", "Back to normal", 0), ...koramangala];
  const r = await syncOwner(ownerId);
  assert.equal(r.fresh, 1);
  assert.equal(r.done, false);
  assert.match(r.error ?? "", /Whitefield/);
});

test("a repeat guest is one guest with two visits, and can be deleted for good", async () => {
  const brand = (await brandsFor(ownerId))[0];
  const visit = async (text: string, rating: number) => {
    const g = await saveGuest({ businessId: brand.id, brand: brand.name, phone: "+919000000001", name: "Asha" });
    await prisma.review.create({ data: { rating, userReview: text, reviewerName: "Asha", guestId: g.id, businessId: brand.id, businessLocationId: brand.outlets[0].id, aiResponse: "", aiSummary: "", aiActions: "" } });
  };
  await visit("Lovely", 5);
  await visit("Cold pizza", 2);
  const [guest, ...rest] = await listGuests(ownerId, "90000 00001");
  assert.equal(rest.length, 0);
  assert.equal(guest.visits.length, 2);
  assert.equal(guest.slipping, true);
  assert.deepEqual(await listGuests(otherId), []);
  const stored = await prisma.guest.findUniqueOrThrow({ where: { id: guest.id } });
  assert.ok(!stored.phoneEncrypted.includes("9000000001"));
  assert.equal(await deleteGuest(otherId, guest.id), false);
  assert.equal(await deleteGuest(ownerId, guest.id), true);
  const left = await prisma.review.findMany({ where: { businessId: brand.id } });
  assert.ok(left.length === 2 && left.every((r) => r.userReview === "" && r.reviewerName === null && r.guestId === null));
});
