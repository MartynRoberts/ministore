"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import styles from "./FavouriteFeedback.module.css";

function Toast({ message }: { message: string }) {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const paused = hovered || focused;

  useEffect(() => {
    if (paused || dismissed) return;
    const timer = leaving
      ? setTimeout(() => setDismissed(true), 175)
      : setTimeout(() => setLeaving(true), 4700);
    return () => clearTimeout(timer);
  }, [dismissed, leaving, paused]);

  if (dismissed) return null;

  return (
    <div
      className={`${leaving ? styles.leaving : styles.toast} pointer-events-auto flex max-w-md flex-wrap items-baseline gap-x-3 gap-y-1 rounded-lg border border-border bg-surface px-4 py-3 text-sm font-medium text-text shadow-card`}
      onMouseEnter={() => { setHovered(true); setLeaving(false); }}
      onMouseLeave={() => setHovered(false)}
    >
      <p>{message}</p>
      <Link
        href="/favourites"
        className="shrink-0 font-semibold underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        onFocus={() => { setFocused(true); setLeaving(false); }}
        onBlur={() => setFocused(false)}
        onNavigate={() => setDismissed(true)}
      >
        View favourites
      </Link>
    </div>
  );
}

export default function FavouriteToast({ notice, aboveError }: { notice: { id: number; message: string } | null; aboveError: boolean }) {
  return (
    <div className={`pointer-events-none fixed inset-x-4 z-[90] flex justify-center ${aboveError ? "bottom-24" : "bottom-4"}`}>
      <span className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {notice && <span key={notice.id}>{notice.message}</span>}
      </span>
      {notice && <Toast key={notice.id} message={notice.message} />}
    </div>
  );
}
