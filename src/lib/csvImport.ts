/** Reads an uploaded file of reviews, so a brand can start before Google approves access. */
import { createHash } from "crypto";

export function parseCsv(input: string): string[][] {
  const text = input.replace(/^\uFEFF/, "");
  const firstLine = text.split(/\r?\n/, 1)[0] ?? "";
  const sep = [",", ";", "\t"].sort((a, b) => firstLine.split(b).length - firstLine.split(a).length)[0];
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"' && cell === "") quoted = true;
    else if (c === sep) { row.push(cell); cell = ""; }
    else if (c === "\n") { row.push(cell.replace(/\r$/, "")); rows.push(row); row = []; cell = ""; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell.replace(/\r$/, "")); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim()));
}

const COLUMNS = {
  brand: ["brand", "business", "restaurant"],
  outlet: ["outlet", "location", "branch", "store"],
  rating: ["rating", "stars", "star rating", "score"],
  text: ["review", "text", "comment", "review text"],
  date: ["date", "time", "created", "review date"],
  name: ["name", "reviewer", "author", "guest"],
} as const;

export type ImportRow = { brand: string; outlet: string; rating: number; text: string; date: Date; name: string | null; key: string };
export type ImportResult = { rows: ImportRow[]; problems: string[] };

/** Accepts 2026-12-31, 31/12/2026 (day first, as in India) and full timestamps. */
export function parseImportDate(raw: string): Date | null {
  const s = raw.trim();
  const dmy = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  const iso = dmy ? `${dmy[3]}-${dmy[2].padStart(2, "0")}-${dmy[1].padStart(2, "0")}` : s;
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
    const d = new Date(`${iso}T06:30:00Z`);
    /** 2026-02-31 would roll over to March. */
    return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(iso) ? d : null;
  }
  if (!/^\d{4}-\d{2}-\d{2}T/.test(iso)) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function readImport(csv: string, fallback: { brand: string; outlet: string }, scope: string): ImportResult {
  const [header, ...body] = parseCsv(csv);
  const problems: string[] = [];
  if (!header) return { rows: [], problems: ["The file is empty."] };
  const names = header.map((h) => h.trim().toLowerCase());
  const at = (key: keyof typeof COLUMNS) => names.findIndex((n) => (COLUMNS[key] as readonly string[]).includes(n));
  const col = { brand: at("brand"), outlet: at("outlet"), rating: at("rating"), text: at("text"), date: at("date"), name: at("name") };
  for (const need of ["rating", "text", "date"] as const) {
    if (col[need] < 0) problems.push(`No "${need === "text" ? "review" : need}" column found.`);
  }
  if (problems.length) return { rows: [], problems };

  const rows: ImportRow[] = [];
  body.forEach((cells, i) => {
    const get = (index: number) => (index >= 0 ? (cells[index] ?? "").trim() : "");
    const rating = Number(get(col.rating).replace(/\s*(?:stars?|\/\s*5|★+)$/i, ""));
    const date = parseImportDate(get(col.date));
    const line = `Line ${i + 2}`;
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) return void problems.push(`${line}: the rating must be 1 to 5.`);
    if (!date) return void problems.push(`${line}: the date was not understood. Use 2026-12-31.`);
    if (date.getTime() > Date.now() + 86_400_000) return void problems.push(`${line}: the date is in the future.`);
    const brand = get(col.brand) || fallback.brand;
    const outlet = get(col.outlet) || fallback.outlet;
    if (!brand || !outlet) return void problems.push(`${line}: no brand or outlet.`);
    const text = get(col.text).slice(0, 5000);
    const name = get(col.name).slice(0, 80) || null;
    const key = createHash("sha256")
      .update([scope, brand, outlet, rating, text, date.toISOString(), name ?? ""].join("\u0001"))
      .digest("hex");
    rows.push({ brand, outlet, rating, text, date, name, key });
  });
  return { rows, problems };
}
