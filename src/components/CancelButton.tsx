"use client";

import { useFormStatus } from "react-dom";

/** The button inside the mark-as-cancelled form, showing that the change is being saved. */
export function CancelButton({ cancelled }: { cancelled: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button className={cancelled ? "btn py-1.5" : "btn btn-ghost py-1.5"} disabled={pending}>
      {pending ? "Saving..." : cancelled ? "↺ Not cancelled after all" : "✕ Mark as cancelled"}
    </button>
  );
}
