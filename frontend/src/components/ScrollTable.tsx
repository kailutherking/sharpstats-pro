import { useEffect, useId, useRef, useState } from "react";
import type { ReactNode } from "react";

export function ScrollTable({ label, className = "", children }: { label: string; className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const hintId = useId();
  const [overflowing, setOverflowing] = useState(false);

  useEffect(() => {
    const scroller = ref.current;
    if (!scroller) { return; }
    const measure = () => setOverflowing(scroller.scrollWidth > scroller.clientWidth);
    measure();
    if (typeof ResizeObserver === "undefined") { return; }
    const observer = new ResizeObserver(measure);
    observer.observe(scroller);
    const table = scroller.firstElementChild;
    if (table) { observer.observe(table); }
    return () => observer.disconnect();
  }, []);

  return <div className="min-w-0">
    {overflowing && <p id={hintId} className="px-4 py-2 text-xs text-muted">Scroll for more columns.</p>}
    <div ref={ref} className={`relative overflow-x-auto focus-visible:outline-2 focus-visible:outline-offset-[-2px]! focus-visible:outline-focus ${className}`}
      role={overflowing ? "region" : undefined} aria-label={overflowing ? label : undefined}
      aria-describedby={overflowing ? hintId : undefined} tabIndex={overflowing ? 0 : undefined}>
      {children}
    </div>
  </div>;
}
