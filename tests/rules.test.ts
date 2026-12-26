import assert from "node:assert/strict";
import { test } from "node:test";
import { exactQuote } from "@/lib/aiReader";
import { parseImportDate, readImport } from "@/lib/csvImport";
import { dayKey, fromDayKey, weekStart } from "@/lib/dates";
import { parseGoogleListing, parseGoogleReview, starsFromGoogle } from "@/lib/google/api";
import { normalizePhone } from "@/lib/guests";
import { scoreTopics } from "@/lib/insights";
import { canAutoReply } from "@/lib/replies";
import { plainReply, replyIsSafe } from "@/lib/replyWriter";
import type { StoredReview } from "@/lib/reviewStore";
import { seriousReasonsFor } from "@/lib/serious";
import { readableText, type TopicTag } from "@/lib/topics";
import { introIsSafe } from "@/lib/weekly";

const review = (rating: number, topics: TopicTag[], more: Partial<StoredReview> = {}): StoredReview => ({
  key: `g:${Math.random()}`, source: "google", rating, text: "words", reviewerName: null, time: new Date(), outletId: "o", outletName: "O",
  brandId: "b", brandName: "B", topics, topicsSource: "ai", mood: "happy", serious: [], replyDraft: null, replyState: "draft", replyText: null,
  replyTime: null, guest: null, ...more,
});
const orders = (kind: TopicTag["kind"]): TopicTag[] => [{ id: "stock_items_orders", kind }];
const ordersScore = (now: StoredReview[], before: StoredReview[] = []) =>
  scoreTopics(now, before).find((t) => t.id === "stock_items_orders")!;

test("Google's star words become numbers", () => {
  assert.deepEqual(["ONE", "TWO", "THREE", "FOUR", "FIVE"].map(starsFromGoogle), [1, 2, 3, 4, 5]);
  assert.equal(starsFromGoogle("STAR_RATING_UNSPECIFIED"), null);
});

test("Google reviews and listings are read, broken ones dropped", () => {
  const r = parseGoogleReview({ name: "accounts/1/locations/2/reviews/abc", starRating: "FOUR", createTime: "2026-12-01T10:00:00Z", reviewer: { displayName: "A", isAnonymous: true } });
  assert.equal(r?.reviewId, "abc");
  assert.equal(r?.reviewerName, null);
  assert.equal(parseGoogleReview({ reviewId: "x", createTime: "2026-12-01T10:00:00Z" }), null);
  const l = parseGoogleListing("accounts/1", { name: "locations/2", title: "Cafe" });
  assert.equal(l?.locationName, "accounts/1/locations/2");
});

test("a complaint inside happy reviews pulls the topic down", () => {
  const t = ordersScore([1, 2, 3].map(() => review(5, orders("complaint"))));
  assert.equal(t.score, 10);
  assert.equal(t.band, "fix");
  assert.ok(t.urgency > 0);
});

test("one angry guest is not a pattern", () => {
  assert.equal(ordersScore([review(1, orders("complaint"))]).urgency, 0);
  assert.equal(ordersScore([review(1, orders("complaint")), review(3, orders("mention")), review(3, orders("mention"))]).urgency, 0);
});

test("much-praised topics are never urgent, falling ones are more urgent", () => {
  assert.equal(ordersScore(Array.from({ length: 50 }, () => review(5, orders("praise")))).urgency, 0);
  const bad = Array.from({ length: 4 }, () => review(2, orders("complaint")));
  const good = Array.from({ length: 4 }, () => review(5, orders("praise")));
  assert.ok(ordersScore(bad, good).urgency > ordersScore(bad, bad).urgency);
});

test("serious reviews are caught, ordinary ones are not", () => {
  assert.deepEqual(seriousReasonsFor("My son got food poisoning after this"), ["Someone may have fallen ill"]);
  assert.deepEqual(seriousReasonsFor("There was a cockroach on the plate"), ["Something in the food"]);
  assert.deepEqual(seriousReasonsFor("They charged me twice and refused to refund"), ["Money taken wrongly"]);
  assert.deepEqual(seriousReasonsFor("Sick burger, the wait was worth it"), []);
  assert.deepEqual(seriousReasonsFor("Food was cold and staff were slow"), []);
});

test("quotes must be the guest's own words", () => {
  assert.equal(exactQuote("The Order was  wrong, sadly", "order was wrong"), "Order was  wrong");
  assert.equal(exactQuote("It’s not slow", "it's not slow"), "It’s not slow");
  assert.equal(exactQuote("Lovely place", "terrible place"), undefined);
});

test("replies never promise money or carry links", () => {
  assert.ok(replyIsSafe(plainReply({ rating: 2, topics: orders("complaint"), serious: [] })));
  for (const bad of ["We will refund you in full today.", "Write to us at help@place.com please.", "Dear [Name], thank you for coming in."]) assert.equal(replyIsSafe(bad), false, bad);
});

test("only plain happy Google reviews can be answered automatically", () => {
  assert.equal(canAutoReply(review(5, orders("praise"))), true);
  assert.equal(canAutoReply(review(5, orders("complaint"))), false);
  assert.equal(canAutoReply(review(3, [])), false);
  assert.equal(canAutoReply(review(5, [], { serious: ["Allergy"] })), false);
  assert.equal(canAutoReply(review(5, [], { topicsSource: "rules" })), false);
  assert.equal(canAutoReply(review(5, [], { source: "qr" })), false);
});

test("the Monday intro cannot invent numbers", () => {
  const facts = '{"reviews":24,"average":"4.1"}';
  assert.equal(introIsSafe("You had 24 reviews this week, averaging 4.1 stars.", facts), true);
  assert.equal(introIsSafe("You had 24 reviews this week, up 30 percent on before.", facts), false);
});

test("weeks start on Monday in India time", () => {
  assert.equal(dayKey(weekStart(new Date("2026-12-20T18:29:00Z"))), "2026-12-14");
  assert.equal(dayKey(weekStart(new Date("2026-12-20T18:31:00Z"))), "2026-12-21");
  assert.equal(dayKey(fromDayKey("2026-12-21")), "2026-12-21");
});

test("phone numbers", () => {
  for (const p of ["9000000001", "+91 90000 00001", "09000000001", "919000000001"]) assert.equal(normalizePhone(p), "+919000000001", p);
  assert.equal(normalizePhone("+44 20 7946 0000"), "+442079460000");
  for (const p of ["12345", "abc", "5000000000"]) assert.equal(normalizePhone(p), null, p);
});

test("uploaded files: quotes, line breaks, dates and bad lines", () => {
  const csv = 'Rating,Review,Date,Outlet\r\n5,"Great, ""really""\nlovely",31/12/2025,HSR\r\n9,bad,2025-01-01,HSR\r\n4,ok,31/02/2025,HSR\r\n';
  const { rows, problems } = readImport(csv, { brand: "B", outlet: "" }, "owner");
  assert.equal(rows.length, 1);
  assert.equal(rows[0].text, 'Great, "really"\nlovely');
  assert.equal(rows[0].date.toISOString().slice(0, 10), "2025-12-31");
  assert.equal(problems.length, 2);
  assert.equal(parseImportDate("yesterday"), null);
});

test("translated Google reviews keep the English half", () => {
  assert.equal(readableText("(Translated by Google) Good food\n\n(Original)\nBuena comida"), "Good food");
  assert.equal(readableText("Buena comida\n\n(Translated by Google)\nGood food"), "Good food");
});
