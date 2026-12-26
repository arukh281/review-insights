/** Rebuilds the shared demo account from invented reviews. Brands, guests and words are all made up. */
import { prisma } from "@/lib/prisma";
import { consentText, DEMO_PHONE, keyedHash } from "@/lib/guests";
import { encryptToken } from "@/lib/googleAuth";
import { plainReply } from "@/lib/replyWriter";
import { parseTopics } from "@/lib/topics";
import { getWeekly } from "@/lib/weekly";
import rows from "./reviews.json";

const DEMO_SUB = "demo-account";
const DAY = 86_400_000;

export async function resetDemo(): Promise<{ reviews: number }> {
  /** Only ever deletes the demo user; everything it owns goes with it. */
  await prisma.review.deleteMany({ where: { business: { owner: { googleSub: DEMO_SUB, isDemo: true } } } });
  await prisma.user.deleteMany({ where: { googleSub: DEMO_SUB, isDemo: true } });

  const user = await prisma.user.create({ data: { googleSub: DEMO_SUB, isDemo: true, name: "Demo account" } });
  const link = await prisma.googleAccountLink.create({
    data: { ownerId: user.id, accessToken: "", refreshToken: "", tokenExpiry: new Date(0), scope: "", lastSyncedAt: new Date() },
  });
  const outlets = new Map<string, { brandId: string; outletId: string; listingId: string }>();
  let made = 0;
  for (const brandName of [...new Set(rows.map((r) => r.brand))]) {
    const brand = await prisma.business.create({
      data: { ownerId: user.id, displayName: brandName, createdAt: new Date(Date.now() - 100 * DAY + made++ * 1000) },
    });
    await prisma.reviewToken.create({ data: { businessId: brand.id, token: `demo-${brandName.normalize("NFD").replace(/[^a-z]+/gi, "").toLowerCase()}` } });
    for (const [i, name] of [...new Set(rows.filter((r) => r.brand === brandName).map((r) => r.outlet))].entries()) {
      const outlet = await prisma.businessLocation.create({ data: { businessId: brand.id, name, sortOrder: i } });
      const listing = await prisma.googleLocation.create({
        data: {
          linkId: link.id, accountName: "accounts/demo", locationName: `accounts/demo/locations/${outlet.id}`,
          locationTitle: `${brandName} - ${name}`, address: `${name}, Bengaluru`, businessLocationId: outlet.id, backfilledAt: new Date(),
        },
      });
      outlets.set(`${brandName}|${name}`, { brandId: brand.id, outletId: outlet.id, listingId: listing.id });
    }
  }

  const now = Date.now();
  await prisma.externalReview.createMany({
    data: rows.map((r, i) => {
      const topics = parseTopics(r.topics);
      const input = { rating: r.stars, topics, serious: r.serious };
      const time = new Date(now - r.daysAgo * DAY - ((i * 37) % 600) * 60_000);
      /** Older reviews already have an answer, so the inbox looks lived in. */
      const answered = r.daysAgo > 6 && r.serious.length === 0;
      return {
        platform: "GOOGLE" as const, externalReviewId: `demo-${i}`, locationId: outlets.get(`${r.brand}|${r.outlet}`)!.listingId,
        rating: r.stars, comment: r.text, reviewerName: r.name, createTime: time, updateTime: time,
        topics, topicsSource: "ai", mood: r.mood, seriousReasons: r.serious,
        ...(answered
          ? { replyState: "posted", replyText: plainReply(input), replyUpdateTime: new Date(time.getTime() + DAY) }
          : { replyState: r.serious.length ? "held" : "draft", replyDraft: plainReply(input) }),
      };
    }),
  });

  /** Repeat guests from the QR form: Google keeps one review each, GuestWhat keeps every visit. */
  const GUESTS = [
    { name: "Meera", brand: "The Slice Room", outlet: "Koramangala", visits: [
      { ago: 41, stars: 5, text: "Loved the margherita, crust was perfect.", topics: [{ id: "food_drinks", kind: "praise", quote: "crust was perfect" }] },
      { ago: 19, stars: 4, text: "Still great pizza but they forgot our garlic dip.", topics: [{ id: "food_drinks", kind: "praise", quote: "great pizza" }, { id: "stock_items_orders", kind: "complaint", quote: "forgot our garlic dip" }] },
      { ago: 3, stars: 2, text: "Wrong pizza again. Third visit and I had to send it back.", topics: [{ id: "stock_items_orders", kind: "complaint", quote: "Wrong pizza again" }] },
    ] },
    { name: "Daniel", brand: "Café Baguette", outlet: "Lavelle Road", visits: [
      { ago: 33, stars: 3, text: "Coffee was lovely, waited ages for the bill.", topics: [{ id: "food_drinks", kind: "praise", quote: "Coffee was lovely" }, { id: "staff_service", kind: "complaint", quote: "waited ages for the bill" }] },
      { ago: 8, stars: 5, text: "Much quicker this time, and the almond croissant was superb.", topics: [{ id: "staff_service", kind: "praise", quote: "Much quicker this time" }, { id: "food_drinks", kind: "praise", quote: "almond croissant was superb" }] },
    ] },
    { name: "Farah", brand: "Patty Club", outlet: "Whitefield", visits: [
      { ago: 12, stars: 5, text: "Best smash burger near work.", topics: [{ id: "food_drinks", kind: "praise", quote: "Best smash burger" }] },
      { ago: 5, stars: 5, text: "Brought the whole team, everything came out right.", topics: [{ id: "stock_items_orders", kind: "praise", quote: "everything came out right" }] },
    ] },
  ];
  for (const g of GUESTS) {
    const ids = outlets.get(`${g.brand}|${g.outlet}`)!;
    const guest = await prisma.guest.create({
      data: {
        businessId: ids.brandId, name: g.name, phoneHash: keyedHash(`demo:${g.name}`), phoneEncrypted: encryptToken(DEMO_PHONE),
        phoneLast4: "0000", consentText: consentText(g.brand), consentAt: new Date(now - g.visits[0].ago * DAY),
      },
    });
    await prisma.review.createMany({
      data: g.visits.map((v) => {
        const topics = parseTopics(v.topics);
        const createdAt = new Date(now - v.ago * DAY);
        const reply = plainReply({ rating: v.stars, topics, serious: [] });
        return {
          rating: v.stars, userReview: v.text, reviewerName: g.name, guestId: guest.id, source: "qr", createdAt,
          businessId: ids.brandId, businessLocationId: ids.outletId, aiResponse: "", aiSummary: "", aiActions: "",
          topics, topicsSource: "ai", ...(v.ago > 6 ? { replyState: "posted", replyText: reply, replyUpdateTime: createdAt } : { replyState: "draft", replyDraft: reply }),
        };
      }),
    });
  }
  await getWeekly(user.id, undefined, false);
  return { reviews: rows.length + GUESTS.reduce((n, g) => n + g.visits.length, 0) };
}
