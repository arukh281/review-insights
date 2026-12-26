// Checks the AI reader on the labelled reviews (costs about one US cent).
// Run: npx tsx --env-file=.env scripts/topic-complaints/check-ai.ts
// Quote the "held" half; do not tune the prompt on it.
import { readFileSync } from "fs";
import { READ_BATCH_SIZE, readReviewsWithAi, type Reading } from "@/lib/aiReader";

type Row = { stars: number; text: string; complaints: string[]; praised: string[] };
const rows: Row[] = JSON.parse(readFileSync("scripts/topic-complaints/reviews.json", "utf8"));

async function main() {
  const batches: Row[][] = [];
  for (let i = 0; i < rows.length; i += READ_BATCH_SIZE) batches.push(rows.slice(i, i + READ_BATCH_SIZE));
  const readings = (
    await Promise.all(batches.map((b) => readReviewsWithAi(b.map((r) => ({ rating: r.stars, comment: r.text })))))
  ).flat();
  for (const [name, parity] of [["dev", 0], ["held", 1]] as const) {
    let tp = 0, fp = 0, fn = 0, hidden = 0, caught = 0, clean = 0, falseAlarm = 0, unread = 0, serious = 0;
    rows.forEach((row, i) => {
      if (i % 2 !== parity) return;
      const reading: Reading | null = readings[i];
      if (!reading) { unread++; return; }
      const found = reading.topics.filter((t) => t.kind === "complaint").map((t) => t.id as string);
      const right = found.filter((x) => row.complaints.includes(x)).length;
      tp += right; fp += found.length - right; fn += row.complaints.length - right;
      if (reading.serious.length) serious++;
      if (row.stars >= 4) {
        if (row.complaints.length) { hidden++; if (right) caught++; }
        else { clean++; if (found.length) falseAlarm++; }
      }
      if (name === "dev" && process.argv[2] && (found.length !== right || right < row.complaints.length))
        console.log(row.stars, row.text, "| found", found.join(), "| labelled", row.complaints.join());
    });
    console.log(name, { precision: +(tp / (tp + fp)).toFixed(2), recall: +(tp / (tp + fn)).toFixed(2),
      hiddenComplaintsFound: `${caught}/${hidden}`, falseAlarms: `${falseAlarm}/${clean}`, unread, serious });
  }
}
main();
