# GuestWhat

Reads a restaurant group's guest reviews and shows what to fix first at every outlet.

## What it does

- **Home:** the most urgent topic at any outlet, with the guests' own words marked.
- **Outlets:** every outlet scored on food, service, orders, price, cleanliness and delivery.
- **Reviews:** one inbox. Replies are drafted; a person approves them. Serious ones are held.
- **Monday:** one printable page about the week that ended.
- **Guests:** Google keeps one review per person. The QR form keeps every visit.
- **Settings:** brands, outlets, Google, QR codes, uploading reviews from a file.

## How a score is made

AI finds what a guest praised or complained about, and must quote the guest's exact words. Set rules do the rest (`src/lib/insights.ts`, `src/lib/topicComplaints.ts`):

1. A complaint counts as at most 2 stars for that topic, praise as at least 4.
2. The average becomes 0 to 100, minus up to 15 points for the share of 1 and 2 star ratings.
3. Under 40 is fix now, 40 to 69 is watch, 70 and over is working well.
4. Urgency = mentions × (100 − score) ÷ 100, up to doubled when the score is falling.
5. Fewer than 3 mentions is not scored. Fewer than 2 complaints is never urgent.

Accuracy on 120 invented, labelled reviews: `npx tsx --env-file=.env scripts/topic-complaints/check-ai.ts`. Quote the "held" half and do not tune on it.

## Run it

Needs Node 22 and PostgreSQL.

```bash
npm install
cp .env.example .env      # fill it in
npx prisma migrate deploy
npm run demo:reset        # example account (needs DEMO_MODE=1)
npm run dev
```

`npm test` runs on a separate database called `guestwhat_test` (create it once with `createdb guestwhat_test`). It uses a pretend Google.

## Going live

1. Set every variable in `.env.example` on the host.
2. **Ask Google for Business Profile API access** for the Google Cloud project, and turn on these three APIs: My Business Account Management, My Business Business Information, Google My Business. Until Google approves, sync shows a clear message and reviews can be added from a file.
3. Add the two callback addresses to the Google OAuth client.
4. `vercel.json` runs `/api/cron/daily` at 7:00 in India. It syncs, reads, drafts, makes the Monday page and resets the demo. It needs `CRON_SECRET`.

Changing `SESSION_SECRET` signs everyone out and stops old guests being recognised by phone number. Changing `ENCRYPTION_KEY` makes saved Google sign-ins and phone numbers unreadable.
