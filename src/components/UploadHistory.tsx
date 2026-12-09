import { fmtDate } from "@/lib/dates";

type Upload = { id: string; fileName: string | null; finishedAt: Date | null; startedAt: Date };

const WHEN = { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" } as const;
const SHOWN = 3;

/** Statements uploaded before, newest first. Only the file name is kept, never the PDF. */
export function UploadHistory({ uploads }: { uploads: Upload[] }) {
  if (uploads.length === 0) return null;
  const [last, ...older] = uploads;
  const row = (u: Upload, latest = false) => (
    <li key={u.id} className="flex flex-wrap items-center gap-x-2 gap-y-0.5 py-1.5">
      <span aria-hidden>📄</span>
      <span className={`min-w-0 break-all font-semibold ${u.fileName ? "" : "text-ink-2"}`}>
        {u.fileName ?? "Statement (name not saved)"}
      </span>
      {latest && <span className="chip bg-mint/25 py-0 text-xs">last read</span>}
      <span className="ml-auto text-xs text-ink-2">{fmtDate(u.finishedAt ?? u.startedAt, WHEN)}</span>
    </li>
  );
  return (
    <div className="mt-4 border-t-2 border-line pt-3 text-sm">
      <h3 className="text-xs font-bold uppercase tracking-wide text-ink-2">Uploaded</h3>
      <ul className="mt-1 divide-y divide-line">
        {row(last, true)}
        {older.slice(0, SHOWN - 1).map((u) => row(u))}
      </ul>
      {older.length > SHOWN - 1 && (
        <details className="group">
          <summary className="cursor-pointer select-none py-1 text-xs font-semibold text-accent">
            <span className="group-open:hidden">Show {older.length - (SHOWN - 1)} more</span>
            <span className="hidden group-open:inline">Show fewer</span>
          </summary>
          <ul className="divide-y divide-line">{older.slice(SHOWN - 1).map((u) => row(u))}</ul>
        </details>
      )}
      <p className="mt-1 text-xs text-ink-2">Only the file name is kept. The PDF is read and then thrown away.</p>
    </div>
  );
}
