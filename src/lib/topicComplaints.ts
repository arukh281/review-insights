/**
 * Deterministic "did the guest complain about this topic?" layer.
 *
 * A star rating covers the whole visit, so a 4-star review saying "great pizza
 * but my order was wrong" used to lift the Orders score. Here, a complaint caps
 * that review at `COMPLAINT_RATING_CAP` for the topic it is about; every other
 * topic keeps the guest's own rating. No ML: same text, same answer.
 *
 * Unlike `THEME_BUCKETS` (which only spots topics, so "food" is a keyword),
 * every pattern here must mean something went wrong.
 */
import type { SubjectBucketId } from "@/lib/bucketIntelligence";
import { isKeywordMatchNegated } from "@/lib/reviewTextThemes";

/** A complained-about topic counts as at most this many stars. */
export const COMPLAINT_RATING_CAP = 2;

/** A topic the guest clearly praises, and does not complain about, counts as at least this. */
export const PRAISE_RATING_FLOOR = 4;

/** Phrases that contain a complaint word but are not complaints. Blanked first. */
const HARMLESS_PHRASES: RegExp[] = [
  /\b(?:can(?:'|no)?t|cannot|could(?:n't| not)) (?:wait|go wrong|fault|complain)\b/g,
  /\bworth (?:the|every|a) (?:\w+ )?(?:wait|price|penny|rupee|money|queue|drive|trip)\b/g,
  /\b(?:open|opens|stays open|serves?) (?:till |until )?(?:so |very |quite )?late\b/g,
  /\blate[- ]night\b/g,
  /\b(?:ice|chilled|nice(?: and)?|perfectly|super) cold\b/g,
  /\bcold (?:coffee|coffees|brew|beer|beers|drinks?|beverages?|pressed|cuts?|day|evening|weather|soda|shake)\b/g,
  /\b(?:to die for|sinfully|insanely|crazy|wicked|stupidly) \w+/g,
  /\b(?:you(?:'re| are)|you(?:'ll| will) be) missing(?: out)?\b/g,
  /\bmissing out\b/g,
  /\bran out of (?:space|room|words|patience|stomach)\b/g,
  /\bnot a (?:drop|bit|thing) (?:\w+ ){0,4}(?:spilled|spilt|leaked|missing)\b/g,
  /\b(?:cold|leftover) (?:pizza|slices?) (?:the )?(?:next|in the) (?:morning|day)\b/g,
  /\b(?:miss|missed|missing) (?:this|the|their|these) (?:place|pizza|food|burgers?)\b/g,
  /\b(?:never|nothing|not once|hardly ever|zero|without|no) (?:\w+ ){0,3}(?:wrong|complaints?|issues?|problems?|delays?|disappoint\w*)\b/g,
  /\bnever (?:been )?disappoint\w*\b/g,
  /\bslow[- ](?:cooked|roasted|fermented|proofed|baked)\b/g,
  /\bdry (?:rub|aged|fruits?|martini)\b/g,
  /\bburnt (?:garlic|butter|cheese|cheesecake|chilli)\b/g,
  /\b(?:smells?|smelled|smelling) (?:\w+ )?(?:amazing|great|good|heavenly|divine|so good|delicious)\b/g,
];

/** Clear complaints, per topic. Matched on word boundaries, negation respected. */
const COMPLAINT_PATTERNS: Record<SubjectBucketId, string[]> = {
  staff_service: [
    "(?:very |too |so |bit |really |little |painfully )?slow(?: service)?",
    "wait(?:ed|ing)? (?:for |almost |over |nearly |around |about )*(?:\\w+ ){0,3}(?:\\d+ ?(?:min\\w*|hours?|hrs?)|an hour|half an hour|ages|forever|(?:too|so|very) long)",
    "\\d+ ?(?:min|mins|minutes) (?:wait|to get|for (?:a|the|our|my))",
    "(?:long|longer|endless) (?:wait|waiting|queue|line)",
    "(?:took|takes|taking) (?:way |far )?(?:too |so |very |quite )?(?:long|forever|ages|(?:almost |nearly |over )?(?:an hour|\\d+ ?min\\w*))",
    "rude\\w*", "impolite", "unprofessional", "inattentive", "unfriendly", "arrogant",
    "(?:stand|standing|stood|sit|sitting|sat|wait|waiting|waited) (?:\\w+ ){0,3}(?:\\d+ ?(?:min\\w*|hours?|hrs?)|an hour|half an hour)",
    "(?:one|an|half an|two|1|2) (?:hour|hours|hr|hrs) (?:for|to|later|before|wait)", "delayed", "nobody (?:came|bothered|cared|attended)",
    "no one (?:came|bothered|cared|attended|picks|picked)", "(?:waiter|staff|server|they) forgot (?:us|about us|our table)",
    "(?:laughed|shouted|argued) (?:at|when|with)", "asked (?:twice|thrice|\\d+ times|(?:\\w+ ){0,2}times)", "(?:only|just) (?:one|1|two|2) (?:person|guy|staff|waiter|server)\\w*",
    "ignored", "ignoring", "yelled", "bad attitude", "short[- ]staffed", "understaffed",
    "(?:had to|have to|kept) (?:call|calling|ask|asking|remind|reminding|chase|chasing|wave|waving)",
  ],
  food_drinks: [
    "cold", "stale", "soggy", "bland", "tasteless", "overcooked", "undercooked", "burnt",
    "burned", "rubbery", "mushy", "watery", "chewy", "too (?:salty|oily|greasy|dry|sweet|spicy|sour)",
    "(?:bit|little|quite|very|so) (?:salty|oily|greasy|dry|bland)", "greasy", "inedible",
    "raw", "lukewarm", "food poisoning", "(?:felt|fell|got|was|were|feeling) (?:\\w+ )?(?:sick|ill)",
    "upset stomach", "vomit\\w*", "limp", "flattened", "meh", "(?:just|only) (?:ok|okay|average)", "(?:was|is|were|are|tasted|felt) average", "nothing (?:tasted|was|is) (?:fresh|good|special|great)", "disgusting", "(?:quantity|portions?|cheese|filling|toppings?) (?:\\w+ ){0,3}(?:reduced|decreased|barely|less|gone down)", "(?:small|tiny|smaller|less) (?:portions?|quantity)",
    "portions? (?:\\w+ ){0,3}(?:small|tiny|smaller|shrunk|less)",
    "(?:found|had) (?:a |an )?(?:hair|insect|bug|cockroach|plastic)",
  ],
  cleanliness_ambience: [
    "dirty", "unclean", "filthy", "sticky", "stinks?", "stinking", "smelly", "bad smell",
    "cockroach\\w*", "flies", "rats?", "mice", "hair in", "smell(?:s|ed|ing)? (?:of|like)", "grease (?:from|on)", "greasy (?:table|tables|plates?|floor)", "stains?", "blasting", "screaming", "smoke", "headache", "ac (?:\\w+ ){0,2}(?:leaking|broken|off|not)", "too (?:loud|noisy|crowded|cramped|dark|hot|warm|stuffy)",
    "(?:very|so|really|bit|quite|super) (?:loud|noisy|cramped|stuffy|congested)", "noisy",
    "cramped", "congested", "stuffy", "(?:not|weren't|wasn't|isn't) (?:\\w+ )?(?:wiped|cleaned)",
  ],
  stock_items_orders: [
    "(?:order|item|items|pizza|burger|sandwich|drink|dish|one|topping|toppings|sauce|thing) (?:\\w+ ){0,3}(?:wrong|incorrect|missing|mixed up|messed up)",
    "(?:wrong|incorrect) (?:\\w+ )?(?:order|item|items|pizza|burger|sandwich|drink|dish|topping|toppings|size|sauce|one|table|thing)",
    "(?:missing|missed|forgot|forgotten|forgetting) (?!us\\b|about\\b|our table|how\\b|that\\b)(?:\\w+ ){0,3}\\w+", "(?:had|have|has) no (?:\\w+ ){0,3}left", "(?:came|sent|delivered|arrived|parcel) (?:\\w+ ){0,3}without",
    "messed up", "mixed up", "not what (?:i|we) (?:\\w+ )?ordered", "out of stock", "sold out",
    "unavailable", "(?:ran|run|running) out of", "didn't (?:get|receive|have) (?:my|our|the|half)",
    "(?:wasn't|weren't|isn't|aren't|not) available",
  ],
  pricing_trust: [
    "expensive", "overpriced", "pricey", "pricy", "costly", "steep", "rip[- ]?off", "scam\\w*",
    "overcharged?", "charged (?:\\w+ ){0,2}(?:twice|extra|double|wrong)", "hidden (?:fees?|charges?)",
    "not worth", "(?:price|prices|bill) (?:\\w+ ){0,3}(?:high|higher|too much|wrong|gone up|increased)",
    "(?:high|higher) (?:price|prices|side)", "(?:refused|denied|no|asked for|want(?:ed)?) (?:\\w+ ){0,2}refund", "poor value", "too much (?:money|for|yaar|ya|man|bro)", "\\d{2,5} (?:\\w+ ){0,5}too much", "service charges?", "(?:rates?|prices?|cost) (?:\\w+ ){0,2}(?:increased|hiked|gone up|went up)", "cheated", "never ordered", "(?:above|more than) (?:the )?(?:menu|mrp)", "(?:prices?|bill|rates?) (?:\\w+ ){0,7}(?:dont|don't|doesn't|didn't|not) match",
  ],
  delivery_ops: [
    "(?<!\\bac )(?:spilled|spilt|spilling|leaked|leaking|leaky)", "flimsy (?:\\w+ )?(?:cover|box|bag|packaging|container)", "all over the bag", "never (?:received|arrived|delivered|came)", "(?:order|parcel|food|pizza|it) (?:reached|arrived|came|delivered) (?:\\w+ )?(?:cold|soggy|squashed|crushed)",  "(?:box|packaging|packing|package) (?:\\w+ ){0,3}(?:crushed|torn|damaged|open|squashed|broken|poor|bad|flimsy)",
    "(?:crushed|torn|damaged|squashed|flimsy) (?:\\w+ )?(?:box|packaging|package|bag)",
    "delivery (?:\\w+ ){0,4}(?:late|slow|delayed|longer|long|ages|forever)",
    "(?:late|slow|delayed) delivery", "(?:arrived|came|reached|delivered) (?:\\w+ ){0,3}late",
  ],
};

/** Topic words that give a general negative ("terrible", "not great") a subject. */
const TOPIC_WORDS: Record<SubjectBucketId, string> = {
  staff_service: "service(?! charge)|behaviou?r|staff|waiters?|waitress|servers?|manager|cashier|host|hostess",
  food_drinks: "food|pizzas?|burgers?|sandwich(?:es)?|paninis?|fries|pasta|crust|base|bread|bun|patty|cheese|chicken|salad|sauce|dessert|tiramisu|brownie|coffee|drinks?|shakes?|dish(?:es)?|taste|flavou?rs?|toppings?|sides?|wings|dough|starters?|menu",
  cleanliness_ambience: "washrooms?|toilets?|restrooms?|bathrooms?|loo|tables?|floors?|place|music|ambien[ct]e|atmosphere|seating|seats?|hygiene|cleanliness|ac",
  stock_items_orders: "orders?",
  pricing_trust: "price|prices|pricing|value|bill|billing|cost",
  delivery_ops: "delivery|packaging|packing|courier",
};

const GENERAL_NEGATIVE =
  /\b(?:bad|terrible|awful|horrible|poor|pathetic|disappoint(?:ing|ed|ment)|mediocre|subpar|underwhelming|worst|average at best|let ?down|disaster|needs? (?:\w+ ){0,2}(?:work|improvement|improving|attention)|(?:could|can|should) (?:have been |be |do |use |improve)(?:\w+ ){0,2}(?:better|faster|quicker|cleaner|hotter|warmer|fresher|crisper|friendlier|bigger|improved|improvement)?|went downhill|gone down)\b/g;

/** "not good", "wasn't fresh", "never hot": the negation IS the complaint. */
const NEGATED_POSITIVE =
  /\b(?:not|never|hardly|barely|wasn't|weren't|isn't|aren't|wasnt|werent|isnt|arent|didn't|doesn't)(?: (?:very|so|that|really|quite|too|even|at all|as|the|up|feel|seem|look|taste))* (?:good|great|fresh|clean|hot|crisp|crispy|warm|friendly|helpful|attentive|polite|fast|quick|tasty|best|nice|cooked|to the mark|happy)\b/g;

const PRAISE =
  /\b(?:amazing|awesome|excellent|fantastic|superb|outstanding|delicious|yummy|tasty|perfect|lovely|loved?|best|great|wonderful|brilliant|fab|fabulous|friendly|helpful|polite|spotless|good)\b/g;

function clausesOf(text: string): string[] {
  return text
    .split(/[.,;!?:\n()]+|\s[-–—]+\s|\b(?:but|however|though|although|whereas|yet|except|only thing)\b/)
    .map((c) => c.trim())
    .filter(Boolean);
}

function hasLiveMatch(clause: string, re: RegExp): boolean {
  re.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(clause)) !== null) {
    if (!isKeywordMatchNegated(clause, m.index, m[0].length)) return true;
    if (re.lastIndex === m.index) re.lastIndex++;
  }
  return false;
}

const SUBJECT_IDS = Object.keys(COMPLAINT_PATTERNS) as SubjectBucketId[];
const COMPILED = SUBJECT_IDS.map((id) => ({
  id,
  complaints: COMPLAINT_PATTERNS[id].map((p) => new RegExp(`\\b(?:${p})\\b`, "g")),
  topic: new RegExp(`\\b(?:${TOPIC_WORDS[id]})\\b`),
}));

/** Topics this review complains about. Reads the guest's words; the AI summary only when there are none. */
export function complaintSubjectsForReview(
  comment: string | null,
  aiSummary: string | null
): SubjectBucketId[] {
  let text = (comment?.trim() ? comment : aiSummary ?? "").toLowerCase().replace(/[’‘]/g, "'");
  for (const re of HARMLESS_PHRASES) text = text.replace(re, " ");
  const found = new Set<SubjectBucketId>();
  for (const clause of clausesOf(text)) {
    const generalNegative =
      hasLiveMatch(clause, GENERAL_NEGATIVE) || clause.search(NEGATED_POSITIVE) >= 0;
    for (const { id, complaints, topic } of COMPILED) {
      if (found.has(id)) continue;
      if (complaints.some((re) => hasLiveMatch(clause, re)) || (generalNegative && topic.test(clause))) {
        found.add(id);
      }
    }
  }
  return SUBJECT_IDS.filter((id) => found.has(id));
}

/** Topics this review clearly praises, leaving out any it also complains about. */
export function praisedSubjectsForReview(
  comment: string | null,
  aiSummary: string | null
): SubjectBucketId[] {
  const text = (comment?.trim() ? comment : aiSummary ?? "").toLowerCase().replace(/[’‘]/g, "'");
  const complaints = new Set(complaintSubjectsForReview(comment, aiSummary));
  const found = new Set<SubjectBucketId>();
  for (const clause of clausesOf(text)) {
    if (!hasLiveMatch(clause, PRAISE)) continue;
    /** "could have been great", "used to be good", "expected better": not praise. */
    if (/\b(?:could|should|would|used to|expected|supposed|hoped)\b/.test(clause)) continue;
    for (const { id, topic } of COMPILED) if (topic.test(clause)) found.add(id);
  }
  return SUBJECT_IDS.filter((id) => found.has(id) && !complaints.has(id));
}

/** The rating this review contributes to one topic. A complaint wins over praise. */
export function topicRating(rating: number, complained: boolean, praised = false): number {
  if (complained) return Math.min(rating, COMPLAINT_RATING_CAP);
  return praised ? Math.max(rating, PRAISE_RATING_FLOOR) : rating;
}
