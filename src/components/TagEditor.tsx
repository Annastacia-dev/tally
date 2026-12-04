"use client";

import { useState, useTransition } from "react";
import { addTag, removeTag } from "@/app/actions";

const COMMON = ["Rent", "Utilities", "Internet", "Loan", "Savings", "Entertainment", "Work", "Family", "Health"];

/** The user's own labels on a subscription: remove one, or type or pick a new one. */
export function TagEditor({ id, tags, known }: { id: string; tags: string[]; known: string[] }) {
  const [value, setValue] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const has = (t: string) => tags.some((x) => x.toLowerCase() === t.toLowerCase());
  const suggestions = [...new Set([...known, ...COMMON])].filter((t) => !has(t)).slice(0, 8);

  const add = (tag: string) =>
    start(async () => {
      const r = await addTag(id, tag);
      setMessage(r.ok ? null : r.message);
      if (r.ok) setValue("");
    });

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-1.5">
        {tags.length === 0 && <span className="text-sm text-ink-2">No tags yet.</span>}
        {tags.map((t) => (
          <span key={t} className="chip gap-1 bg-accent/15 pr-1">
            {t}
            <button
              type="button"
              aria-label={`Remove tag ${t}`}
              disabled={pending}
              onClick={() => start(() => removeTag(id, t))}
              className="grid h-5 w-5 place-items-center rounded-full text-ink-2 hover:bg-surface-2 hover:text-ink"
            >
              ×
            </button>
          </span>
        ))}
      </div>
      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          add(value);
        }}
      >
        <input
          className="input max-w-56 py-1.5"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="Add a tag, e.g. Rent"
          maxLength={24}
          aria-label="New tag"
        />
        <button className="btn btn-primary py-1.5" disabled={pending || !value.trim()}>
          {pending ? "Saving..." : "Add tag"}
        </button>
        {message && <span className="text-sm font-semibold text-warn">{message}</span>}
      </form>
      {suggestions.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 text-sm">
          <span className="text-ink-2">Quick add:</span>
          {suggestions.map((t) => (
            <button key={t} type="button" disabled={pending} onClick={() => add(t)} className="chip hover:bg-surface-2">
              + {t}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
