import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/auth";
import { WrappedStory } from "@/components/WrappedStory";
import { loadWrapped } from "@/lib/wrapped-data";

const SOURCE_CHIP: Record<string, string> = { email: "📧 Email", mpesa: "📱 M-Pesa", bank: "🏦 Bank", manual: "✍️ By hand" };

function href(year: number, sources: string[], all: readonly string[]) {
  const q = new URLSearchParams({ year: String(year) });
  if (sources.length > 0 && sources.length < all.length) q.set("src", sources.join(","));
  return `/wrapped?${q}`;
}

/** Wrapped: the year in payments, for any one source or several together. */
export default async function WrappedPage({ searchParams }: PageProps<"/wrapped">) {
  const user = await requireUser();
  if (!user) redirect("/");
  const sp = await searchParams;
  const year = typeof sp.year === "string" ? Number(sp.year) : undefined;
  const src = typeof sp.src === "string" ? sp.src.split(",") : undefined;
  const w = await loadWrapped(user.id, user.homeCurrency, { year, sources: src });

  if (w.years.length === 0) {
    return (
      <div className="card mx-auto mt-10 max-w-lg p-8 text-center">
        <div className="text-5xl" aria-hidden>🎁</div>
        <h1 className="mt-4 font-display text-2xl font-bold">Nothing to wrap yet</h1>
        <p className="mt-2 text-ink-2">Scan your inbox or upload a statement, and Tally will wrap up your year.</p>
        <Link href="/sources" className="btn btn-primary mt-6">
          Add a source
        </Link>
      </div>
    );
  }

  const all = w.available;
  const toggle = (s: string) => {
    const next = w.sources.includes(s) ? w.sources.filter((x) => x !== s) : [...w.sources, s];
    return href(w.year, next.length ? next : [s], all);
  };
  const everything = w.sources.length === all.length;

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_auto] lg:items-start">
      <section className="space-y-5">
        <div>
          <h1 className="font-display text-3xl font-bold">Wrapped</h1>
          <p className="text-ink-2">Your year in payments. Wrap one source on its own, or combine them.</p>
        </div>

        {w.years.length > 1 && (
          <div>
            <p className="mb-2 text-xs font-bold uppercase tracking-wider text-ink-2">Year</p>
            <nav className="flex flex-wrap gap-2" aria-label="Year">
              {w.years.map((y) => (
                <Link
                  key={y}
                  href={href(y, w.sources, all)}
                  aria-current={y === w.year ? "page" : undefined}
                  className={`chip px-3 py-1.5 text-sm ${y === w.year ? "bg-accent text-accent-ink" : "hover:bg-surface-2"}`}
                >
                  {y}
                </Link>
              ))}
            </nav>
          </div>
        )}

        <div>
          <p className="mb-2 text-xs font-bold uppercase tracking-wider text-ink-2">Sources in {w.year}</p>
          <nav className="flex flex-wrap gap-2" aria-label="Sources">
            {all.length > 1 && (
              <Link
                href={href(w.year, [...all], all)}
                aria-current={everything ? "true" : undefined}
                className={`chip px-3 py-1.5 text-sm ${everything ? "bg-accent text-accent-ink" : "hover:bg-surface-2"}`}
              >
                All combined
              </Link>
            )}
            {all.map((s) => {
              const on = w.sources.includes(s);
              return (
                <Link
                  key={s}
                  href={toggle(s)}
                  aria-pressed={on}
                  className={`chip px-3 py-1.5 text-sm ${on ? "bg-accent-soft ring-2 ring-accent" : "opacity-60 hover:bg-surface-2 hover:opacity-100"}`}
                >
                  {on ? "✓ " : ""}
                  {SOURCE_CHIP[s] ?? s}
                </Link>
              );
            })}
          </nav>
          {all.length > 1 && <p className="mt-2 text-xs text-ink-2">Tap a source to add it or take it out. The same payment seen in two sources is counted once.</p>}
        </div>

        <p className="text-sm text-ink-2">
          Wrapped counts subscriptions and purchases Tally found. Money sent to people, moved between your own accounts, withdrawn as cash or paid to a loan is left out. Amounts are in {user.homeCurrency}.
        </p>
      </section>

      <section className="w-full lg:w-[26rem]">
        {w.stats ? (
          <WrappedStory key={`${w.year}:${w.sources.join(",")}`} stats={w.stats} year={w.year} sources={w.sources} home={user.homeCurrency} partial={w.partial} />
        ) : (
          <div className="card p-8 text-center text-ink-2">No payments from these sources in {w.year}.</div>
        )}
      </section>
    </div>
  );
}
