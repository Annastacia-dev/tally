import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/auth";
import { CancelButton, LinkButton } from "@/components/CancelButton";
import { ServiceLogo } from "@/components/ServiceLogo";
import { EditToggle } from "@/components/SubscriptionEditor";
import { TagEditor } from "@/components/TagEditor";
import { setCancelled, setStatus } from "@/app/actions";
import { prisma } from "@/lib/db";
import { fmtDate, isoDay } from "@/lib/dates";
import { CYCLE_LABEL, SOURCE_LABEL } from "@/lib/labels";
import { convert, formatMoney } from "@/lib/money";
import { loadRates } from "@/lib/rates";
import { brandColor } from "@/lib/services";

/** One subscription: every payment Tally found for it, and the user's tags. */
export default async function SubscriptionPage({ params }: PageProps<"/dashboard/subscriptions/[id]">) {
  const user = await requireUser();
  if (!user) redirect("/");
  const { id } = await params;
  const sub = await prisma.subscription.findFirst({
    where: { id, userId: user.id },
    include: { charges: { orderBy: { chargedAt: "desc" } } },
  });
  if (!sub) notFound();

  await loadRates();
  const home = user.homeCurrency;
  const others = await prisma.subscription.findMany({ where: { userId: user.id }, select: { tags: true } });
  const known = [...new Set(others.flatMap((s) => s.tags))].sort();

  // One payment can leave several records (an invoice and a receipt email, or
  // an email and the M-Pesa line). Like the Home totals, records within a day
  // of each other count as one payment.
  const payments: (typeof sub.charges)[] = [];
  for (const c of sub.charges) {
    const last = payments.at(-1);
    if (last && Math.abs(last[0].chargedAt.getTime() - c.chargedAt.getTime()) <= 86_400_000) last.push(c);
    else payments.push([c]);
  }
  const charges = payments.map((p) => p[0]);

  // Totals in the subscription's own currency when every payment shares it, else in the home currency.
  const oneCurrency = charges.every((c) => c.currency === sub.currency);
  const totalCurrency = oneCurrency ? sub.currency : home;
  const total = charges.reduce((sum, c) => sum + convert(c.amount, c.currency, totalCurrency), 0);
  const first = charges.at(-1)?.chargedAt;
  const long = { day: "numeric", month: "short", year: "numeric" } as const;
  const dismissed = sub.status === "dismissed";
  // A charge more than a day after cancelling means it may not have stopped.
  const chargedAfter = Boolean(sub.cancelledAt && sub.lastChargedAt && sub.lastChargedAt.getTime() > sub.cancelledAt.getTime() + 86_400_000);

  return (
    <div className="space-y-5">
      <Link href="/dashboard" className="text-sm font-semibold text-accent">
        ← Home
      </Link>

      <section className="card p-5">
        <div className="flex flex-wrap items-center gap-4">
          <ServiceLogo name={sub.name} color={brandColor(sub.key)} domain={sub.domain} size={56} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-3">
              <h1 className="font-display text-2xl font-bold">{sub.name}</h1>
              <EditToggle
                label="Rename or edit"
                className="text-sm font-semibold text-accent hover:underline"
                initial={{
                  id: sub.id,
                  name: sub.name,
                  amount: sub.amount,
                  currency: sub.currency,
                  cycle: sub.cycle,
                  nextRenewalAt: sub.nextRenewalAt ? isoDay(sub.nextRenewalAt) : "",
                }}
              />
            </div>
            <p className="text-sm text-ink-2">{sub.plan ?? sub.category ?? "Subscription"}</p>
          </div>
          <p className="font-display text-2xl font-bold tabular-nums">
            {formatMoney(sub.amount, sub.currency)}
            <span className="text-sm font-semibold text-ink-2">{CYCLE_LABEL[sub.cycle]}</span>
          </p>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-1.5">
          <span className="chip">{sub.cycle === "unknown" ? "cycle unknown" : sub.cycle}</span>
          {sub.sources.map((src) => (
            <span key={src} className="chip">
              {SOURCE_LABEL[src] ?? src}
            </span>
          ))}
          {sub.status === "detected" && <span className="chip bg-sun/25 text-ink">needs review</span>}
          {dismissed && <span className="chip bg-surface-2 text-ink">not a subscription</span>}
          {dismissed ? null : sub.cancelledAt ? (
            <>
              <span className="chip bg-surface-2 text-ink">cancelled</span>
              {sub.trial && <span className="chip bg-sun/25 text-ink">free trial</span>}
            </>
          ) : (
            sub.possiblyCancelled && <span className="chip bg-warn/15 text-ink">possibly cancelled</span>
          )}
          <span className="ml-auto text-sm text-ink-2">
            {dismissed
              ? ""
              : sub.cancelledAt
              ? `Cancelled ${fmtDate(sub.cancelledAt, long)}`
              : sub.possiblyCancelled
              ? sub.lastChargedAt && `Last paid ${fmtDate(sub.lastChargedAt, long)}`
              : sub.nextRenewalAt
                ? `Renews ${fmtDate(sub.nextRenewalAt, long)}`
                : "No renewal date"}
          </span>
        </div>
        {chargedAfter && !dismissed && (
          <p className="mt-4 rounded-xl border-2 border-warn bg-warn/10 px-3 py-2 text-sm font-semibold" role="status">
            ⚠ You were charged on {fmtDate(sub.lastChargedAt!, long)}, after you marked this cancelled. Check that it really stopped.
          </p>
        )}
        <div className="mt-4 space-y-2 border-t-2 border-line pt-3 text-sm">
          {dismissed ? (
            <form action={setStatus.bind(null, sub.id, "detected")} className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="text-ink-2">Left out of your subscriptions and reminders. Its payments count as purchases.</span>
              <LinkButton>Undo</LinkButton>
            </form>
          ) : sub.cancelledAt ? (
            <form action={setCancelled.bind(null, sub.id, false)} className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="text-ink-2">Left out of your totals and reminders. Its payments stay here.</span>
              <CancelButton cancelled />
            </form>
          ) : (
            <details className="group">
              <summary className="flex cursor-pointer list-none items-center gap-2 text-ink-2 [&::-webkit-details-marker]:hidden">
                <span>Stopped paying for this?</span>
                <span className="font-semibold text-accent group-open:hidden">Mark as cancelled</span>
                <span className="hidden font-semibold text-accent group-open:inline">Not now</span>
              </summary>
              <form action={setCancelled.bind(null, sub.id, true)} className="mt-3 flex flex-wrap items-end gap-3 rounded-xl bg-surface-2 p-3">
                <label className="grid gap-1">
                  <span className="text-xs font-semibold text-ink-2">Cancelled on (empty means today)</span>
                  <input type="date" name="cancelledOn" max={isoDay(new Date())} className="input py-1.5" />
                </label>
                <label className="flex items-center gap-2 pb-2">
                  <input type="checkbox" name="trial" defaultChecked={charges.length === 0} />
                  <span>It was a free trial</span>
                </label>
                <CancelButton cancelled={false} />
              </form>
            </details>
          )}
          {!dismissed && (
            <form action={setStatus.bind(null, sub.id, "dismissed")} className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="text-ink-2">Did Tally get this wrong?</span>
              <LinkButton>Not a subscription</LinkButton>
            </form>
          )}
        </div>
      </section>

      <section className="card p-5">
        <h2 className="mb-3 font-display text-lg font-bold">Tags</h2>
        <TagEditor id={sub.id} tags={sub.tags} known={known} />
      </section>

      <section className="grid gap-3 sm:grid-cols-3">
        <Stat label="Paid in total" value={formatMoney(total, totalCurrency)} />
        <Stat label="Payments" value={String(charges.length)} />
        <Stat label="Paying since" value={first ? fmtDate(first, long) : "Not yet"} />
      </section>

      <section className="card overflow-hidden">
        <div className="flex items-baseline justify-between px-5 pt-5">
          <h2 className="font-display text-lg font-bold">Payments</h2>
        </div>
        {charges.length === 0 ? (
          <p className="px-5 pb-5 pt-2 text-sm text-ink-2">No payments yet. This one was added by hand.</p>
        ) : (
          <ul className="mt-3 divide-y-2 divide-line">
            {payments.map(([c, ...more]) => (
              <li key={c.id} className="flex items-center gap-3 px-5 py-3">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{fmtDate(c.chargedAt, { weekday: "short", ...long })}</p>
                  <p className="text-xs text-ink-2">
                    {c.plan ?? more.find((m) => m.plan)?.plan}
                    {[c, ...more].map((r, i) => (
                      <span key={r.id}>
                        {(i > 0 || c.plan || more.some((m) => m.plan)) && " · "}
                        <Record r={r} />
                      </span>
                    ))}
                  </p>
                </div>
                <p className="shrink-0 font-display font-bold tabular-nums">{formatMoney(c.amount, c.currency)}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

/** Where Tally saw a payment: an M-Pesa receipt number or a link to the email. */
function Record({ r }: { r: { source: string; sourceRef: string } }) {
  const label = SOURCE_LABEL[r.source] ?? r.source;
  if (r.source === "mpesa") return <>{`${label} receipt ${r.sourceRef}`}</>;
  if (r.source === "email") {
    return (
      <a
        href={`https://mail.google.com/mail/u/0/#all/${encodeURIComponent(r.sourceRef)}`}
        target="_blank"
        rel="noreferrer"
        className="font-semibold text-accent underline-offset-2 hover:underline"
      >
        {label}
      </a>
    );
  }
  return <>{label}</>;
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="card p-4">
      <p className="text-xs font-semibold text-ink-2">{label}</p>
      <p className="mt-1 font-display text-xl font-bold tabular-nums">{value}</p>
    </div>
  );
}
