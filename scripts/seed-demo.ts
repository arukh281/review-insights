// Rebuilds the demo account in the database from .env. Run: npm run demo:reset
import { resetDemo } from "@/lib/demo/seed";
resetDemo().then((r) => { console.log(`Demo ready: ${r.reviews} example reviews.`); process.exit(0); }, (e) => { console.error(e); process.exit(1); });
