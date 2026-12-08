"use client";

import React, { useState, useEffect, useRef } from "react";

interface ProgressiveGridProps<T> {
  items: T[];
  batchSize?: number;
  initialCount?: number;
  className?: string;
  resetKey?: string | number;
  renderItem: (item: T, index: number) => React.ReactNode;
}

/**
 * Renders items in gradual batches as the user scrolls near the bottom sentinel,
 * preventing all off-screen cards and images from mounting and downloading at once.
 */
export function ProgressiveGrid<T>({
  items,
  batchSize = 8,
  initialCount = 8,
  className = "",
  resetKey,
  renderItem,
}: ProgressiveGridProps<T>) {
  const [visibleCount, setVisibleCount] = useState<number>(initialCount);
  const sentinelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setVisibleCount(initialCount);
  }, [resetKey, initialCount]);

  const hasMore = visibleCount < items.length;

  useEffect(() => {
    if (!hasMore) return;
    if (typeof window === "undefined" || typeof IntersectionObserver === "undefined") {
      setVisibleCount(items.length);
      return;
    }

    const sentinel = sentinelRef.current;
    if (!sentinel) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisibleCount((prev) => Math.min(prev + batchSize, items.length));
        }
      },
      { rootMargin: "300px 0px" }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMore, batchSize, items.length]);

  const visibleItems = items.slice(0, visibleCount);

  return (
    <div>
      <div className={className}>
        {visibleItems.map((item, idx) => renderItem(item, idx))}
      </div>

      {hasMore && (
        <div ref={sentinelRef} className="mt-8 flex justify-center">
          <button
            type="button"
            onClick={() => setVisibleCount((prev) => Math.min(prev + batchSize, items.length))}
            className="px-6 py-2.5 bg-white/5 hover:bg-racing-red border border-white/15 hover:border-racing-red text-white/80 hover:text-white text-xs font-mono font-bold uppercase tracking-widest transition-colors"
          >
            Load More ({items.length - visibleCount} remaining)
          </button>
        </div>
      )}
    </div>
  );
}
