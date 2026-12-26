/** Small shared names, kept apart from insights.ts so browser code never pulls in the database. */
export type Band = "fix" | "watch" | "good" | "none";
export const BAND_LABEL: Record<Band, string> = {
  fix: "Fix now",
  watch: "Watch",
  good: "Working well",
  none: "Too few reviews",
};
export const RANGES = [
  { days: 7, label: "7 days" },
  { days: 30, label: "30 days" },
  { days: 90, label: "90 days" },
  { days: 365, label: "1 year" },
] as const;
