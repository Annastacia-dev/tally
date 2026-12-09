"use client";

import { useFormStatus } from "react-dom";

/** The button inside the mark-as-cancelled form, showing that the change is being saved. */
export function CancelButton({ cancelled }: { cancelled: boolean }) {
  const { pending } = useFormStatus();
  if (cancelled)
    return (
      <button className="font-semibold text-accent hover:underline disabled:opacity-60" disabled={pending}>
        {pending ? "Saving..." : "Undo"}
      </button>
    );
  return (
    <button className="btn btn-primary ml-auto py-1.5" disabled={pending}>
      {pending ? "Saving..." : "Mark as cancelled"}
    </button>
  );
}
