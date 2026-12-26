import Link from "next/link";
import { Empty, PageHead, hrefWith } from "@/components/ui";
import { addDays } from "@/lib/dates";
import { parseDays } from "@/lib/insights";
import { RANGES } from "@/lib/insightLabels";
import { countReviews, findReviews, getReview, type ReviewWhere } from "@/lib/reviewStore";
import { TOPIC_IDS, type TopicId } from "@/lib/topics";
import { getWorkspace } from "@/lib/workspace";
import { Announce } from "./Announce";
import { Filters } from "./Filters";
import { ReviewRow } from "./ReviewRow";

type Search = Promise<Record<string, string | string[] | undefined>>;
type Both = NonNullable<ReviewWhere["both"]>;

const PATH = "/app/reviews";
const PER_PAGE = 20;
const DEFAULT_DAYS = 90;
const VIEWS = [
  { id: "todo", label: "To answer", state: { replyState: { in: ["draft", "held"] } }, none: "Nothing is waiting for a reply" },
  { id: "held", label: "Held", state: { replyState: "held" }, none: "Nothing is held for you to read" },
  { id: "answered", label: "Answered", state: { replyState: "posted" }, none: "No answered reviews yet" },
  { id: "all", label: "All", state: {}, none: "No reviews" },
] satisfies Array<{ id: string; label: string; state: Both; none: string }>;

function Tabs({ label, items }: { label: string; items: Array<{ href: string; label: string; count?: number; on: boolean }> }) {
  return (
    <nav aria-label={label} className="-mx-1 flex max-w-full gap-1 overflow-x-auto px-1 py-1">
      {items.map((i) => (
        <Link
          key={i.href}
          href={i.href}
          scroll={false}
          aria-current={i.on ? "true" : undefined}
          className={`inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-[9px] px-2 text-sm font-bold sm:px-3.5 sm:text-[0.9375rem] ${
            i.on ? "bg-ink text-white" : "text-soft hover:bg-wash hover:text-ink"
          }`}
        >
          {i.label}
          {i.count !== undefined && <span className="tabular-nums">{i.count}</span>}
        </Link>
      ))}
    </nav>
  );
}

export default async function Reviews({ searchParams }: { searchParams: Search }) {
  const sp = await searchParams;
  const one = (k: string) => {
    const value = sp[k];
    return (Array.isArray(value) ? value[0] : value)?.trim() || undefined;
  };
  const { user, brands, outlets } = await getWorkspace();

  if (brands.length === 0) {
    return (
      <>
        <PageHead title="Reviews" />
        <Empty title="Add your first brand">
          <p>Reviews show up here once a brand and its outlets are added.</p>
          <Link href="/app/settings" className="btn btn-ink mt-6">Open settings</Link>
        </Empty>
      </>
    );
  }

  const view = VIEWS.find((v) => v.id === one("view")) ?? VIEWS[0];
  const days = RANGES.some((r) => r.days === Number(one("days"))) ? parseDays(one("days")) : DEFAULT_DAYS;
  const brand = brands.find((b) => b.id === one("brand"))?.id;
  const outlet = outlets.find((o) => o.id === one("outlet") && (!brand || o.brandId === brand))?.id;
  const topic = TOPIC_IDS.find((t): t is TopicId => t === one("topic"));
  const stars = /^[1-5]$/.test(one("stars") ?? "") ? one("stars") : undefined;
  const q = one("q")?.slice(0, 100);
  const openKey = /^[gi]:[\w-]{1,64}$/.test(one("open") ?? "") ? one("open") : undefined;
  const asked = Math.max(1, Math.floor(Number(one("page"))) || 1);

  const filters = { brand, outlet, topic, stars, q };
  const daysParam = days === DEFAULT_DAYS ? undefined : String(days);
  const current = { view: view.id === "todo" ? undefined : view.id, days: daysParam, ...filters };

  const base: ReviewWhere = {
    ownerId: user.id,
    outletIds: outlets.filter((o) => (!brand || o.brandId === brand) && (!outlet || o.id === outlet)).map((o) => o.id),
    from: addDays(new Date(), -days),
    search: q,
  };
  const shared: Both = {
    ...(stars ? { rating: Number(stars) } : {}),
    ...(topic ? { topics: { array_contains: [{ id: topic }] } } : {}),
  };
  const where = (both: Both): ReviewWhere => ({ ...base, both: { ...shared, ...both } });

  const counts = await Promise.all(VIEWS.map((v) => countReviews(where(v.state))));
  const total = counts[VIEWS.indexOf(view)];
  const pages = Math.max(1, Math.ceil(total / PER_PAGE));
  const page = Math.min(asked, pages);
  const skip = (page - 1) * PER_PAGE;

  /* In "To answer", held serious reviews are one list that comes before everything else. */
  async function load() {
    if (view.id !== "todo") return findReviews(where(view.state), { skip, take: PER_PAGE });
    const serious = where({ replyState: "held", seriousReasons: { isEmpty: false } });
    const rest = where({ OR: [{ replyState: "draft" }, { replyState: "held", seriousReasons: { isEmpty: true } }] });
    const seriousCount = await countReviews(serious);
    const first = skip < seriousCount ? await findReviews(serious, { skip, take: PER_PAGE }) : [];
    const after =
      first.length < PER_PAGE
        ? await findReviews(rest, { skip: Math.max(0, skip - seriousCount), take: PER_PAGE - first.length })
        : [];
    return [...first, ...after];
  }
  const [listed, opened] = await Promise.all([load(), openKey && page === 1 ? getReview(user.id, openKey) : null]);
  const rows = opened ? [opened, ...listed.filter((r) => r.key !== opened.key)] : listed;

  const filtered = Object.values(filters).some(Boolean);
  const range = RANGES.find((r) => r.days === days)!.label;
  const link = (change: Record<string, string | undefined>) => hrefWith(PATH, current, { page: undefined, ...change });

  return (
    <Announce>
      <PageHead
        title="Reviews"
        side={
          <Tabs
            label="Time range"
            items={RANGES.map((r) => ({ href: link({ days: r.days === DEFAULT_DAYS ? undefined : String(r.days) }), label: r.label, on: r.days === days }))}
          />
        }
      >
        What guests said, and your answers.
      </PageHead>

      <div className="mb-4">
        <Tabs
          label="Which reviews"
          items={VIEWS.map((v, i) => ({ href: link({ view: v.id === "todo" ? undefined : v.id }), label: v.label, count: counts[i], on: v.id === view.id }))}
        />
      </div>
      <div className="mb-6">
        <Filters brands={brands} v={filters} keep={{ view: current.view, days: daysParam }} />
      </div>

      {rows.length === 0 ? (
        <Empty title={filtered ? "No reviews match these filters" : view.none}>
          <p>
            {filtered
              ? `Nothing in the last ${range} fits. Change a filter or clear them all.`
              : `This covers the last ${range}. Pick a longer time range to look further back.`}
          </p>
          {filtered && (
            <Link href={hrefWith(PATH, { view: current.view, days: daysParam }, {})} className="btn btn-line mt-6">Clear filters</Link>
          )}
        </Empty>
      ) : (
        <ul className="border-b border-line">
          {rows.map((r) => <ReviewRow key={r.key} r={r} />)}
        </ul>
      )}

      {pages > 1 && (
        <nav aria-label="Pages" className="mt-6 flex items-center justify-between gap-3">
          {page > 1 ? (
            <Link href={hrefWith(PATH, current, { page: page === 2 ? undefined : String(page - 1) })} className="btn btn-line">Newer</Link>
          ) : <span />}
          <p className="text-sm text-soft">Page {page} of {pages}</p>
          {page < pages ? (
            <Link href={hrefWith(PATH, current, { page: String(page + 1) })} className="btn btn-line">Older</Link>
          ) : <span />}
        </nav>
      )}
    </Announce>
  );
}
