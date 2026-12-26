/** Set rules for reviews a person must see before anything is sent. */
import { isKeywordMatchNegated } from "@/lib/reviewTextThemes";
import { readableText } from "@/lib/topics";

const RULES: Array<{ reason: string; patterns: RegExp[] }> = [
  {
    reason: "Someone may have fallen ill",
    patterns: [
      /\bfood poison\w*/g,
      /\b(?:fell|felt|got|was|were|became|been|feeling) (?:\w+ )?(?:sick|ill)\b/g,
      /\b(?:vomit\w*|threw up|throwing up|diarrh\w+|hospitali[sz]ed|stomach infection|loose motions?)\b/g,
    ],
  },
  { reason: "Allergy", patterns: [/\b(?:allerg\w+|anaphyla\w+)\b/g] },
  {
    reason: "Something in the food",
    patterns: [
      /\b(?:cockroach\w*|roach(?:es)?|maggots?|insects?|worms?|lizard|rats?|rodents?|mou?ld(?:y)?|fung(?:us|al)|glass piece\w*|piece of (?:glass|plastic|metal))\b/g,
      /\bhair in (?:my|the|our|his|her)\b/g,
      /\bfl(?:y|ies) in (?:my|the|our)\b/g,
      /\bnon[- ]?veg\w* (?:in|instead of|served)\b/g,
    ],
  },
  {
    reason: "Safety or harassment",
    patterns: [
      /\b(?:harass\w*|molest\w*|assault\w*|racist|racism|discriminat\w+|unsafe|threaten\w*|slapped|hit me|injur\w+|burnt my|burned my)\b/g,
    ],
  },
  {
    reason: "Legal or police",
    patterns: [/\b(?:police|consumer court|legal (?:action|notice)|lawyer|fssai|sue (?:you|them)|file a complaint)\b/g],
  },
  {
    reason: "Money taken wrongly",
    patterns: [/\b(?:fraud\w*|scam\w*|cheated|charged (?:me |us )?(?:twice|double)|double charged|no refund|refused (?:a |to )?refund|stole|stolen|theft)\b/g],
  },
];

export const SERIOUS_REASONS = RULES.map((r) => r.reason);

export function seriousReasonsFor(comment: string | null): string[] {
  const text = readableText(comment).toLowerCase().replace(/[’‘]/g, "'");
  if (!text) return [];
  return RULES.filter(({ patterns }) =>
    patterns.some((re) => {
      for (const m of text.matchAll(re)) {
        if (!isKeywordMatchNegated(text, m.index, m[0].length)) return true;
      }
      return false;
    })
  ).map((r) => r.reason);
}
