import { useLayoutEffect, useRef } from "react";
import type { MouseEvent, PointerEvent, ReactNode } from "react";
import { X } from "lucide-react";

type ModalLabel = { "aria-label": string } | { "aria-labelledby": string };

function isBackdrop(event: PointerEvent<HTMLDialogElement> | MouseEvent<HTMLDialogElement>) {
  const bounds = event.currentTarget.getBoundingClientRect();
  return event.target === event.currentTarget
    && (event.clientX < bounds.left || event.clientX >= bounds.right
      || event.clientY < bounds.top || event.clientY >= bounds.bottom);
}

/** Mount only while open so the browser can make the rest of the page inert and restore focus on close. */
export function Modal({ children, className, onClose, ...label }: ModalLabel & { children: ReactNode; className: string; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const pressedBackdrop = useRef(false);
  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog) { return; }
    const trigger = document.querySelector<HTMLElement>(":focus");
    dialog.showModal();
    return () => {
      dialog.close();
      if (document.activeElement === document.body) {
        const restore = trigger?.isConnected ? trigger : document.querySelector<HTMLElement>("[data-route-focus]");
        restore?.focus({ preventScroll: true });
      }
    };
  }, []);

  return <dialog
    {...label}
    ref={ref}
    aria-modal="true"
    className={`app-modal ${className}`}
    onCancel={(event) => { event.preventDefault(); onClose(); }}
    onPointerDown={(event) => { pressedBackdrop.current = isBackdrop(event); }}
    onClick={(event) => {
      if (pressedBackdrop.current && isBackdrop(event)) { onClose(); }
      pressedBackdrop.current = false;
    }}
  >{children}</dialog>;
}

export function ModalCloseButton({ onClose, label = "Close", className = "", disabled = false }: {
  onClose: () => void;
  label?: string;
  className?: string;
  disabled?: boolean;
}) {
  return <button type="button" onClick={onClose} aria-label={label} disabled={disabled} className={`grid size-9 shrink-0 place-items-center rounded-lg border border-control text-muted hover:bg-surface-sunken hover:text-foreground ${className}`}>
    <X size={16} absoluteStrokeWidth strokeWidth={1.5} aria-hidden="true" />
  </button>;
}
