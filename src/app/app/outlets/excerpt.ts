/** A short piece of a review that still contains the words we mark. */
export function excerpt(text: string, quote: string | undefined, max: number): string {
  if (text.length <= max) return text;
  const at = quote ? Math.max(0, text.indexOf(quote)) : 0;
  const room = Math.max(0, max - (quote?.length ?? 0));
  let start = Math.max(0, at - Math.floor(room / 2));
  const end = Math.min(text.length, Math.max(start + max, at + (quote?.length ?? 0)));
  start = Math.max(0, Math.min(start, end - max));
  /** Cut between words, never inside the marked part. */
  if (start > 0) {
    const space = text.indexOf(" ", start);
    if (space >= 0 && space < at) start = space + 1;
  }
  let stop = end;
  if (end < text.length) {
    const space = text.lastIndexOf(" ", end);
    if (space > at + (quote?.length ?? 0)) stop = space;
  }
  return `${start > 0 ? "… " : ""}${text.slice(start, stop)}${stop < text.length ? " …" : ""}`;
}
