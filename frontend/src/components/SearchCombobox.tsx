import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import type { KeyboardEvent, ReactNode } from "react";
import { Search, X } from "lucide-react";

type SearchOption<T> = { id: string; result: T; title: string; detail: string; kind: string; image?: ReactNode };

export function SearchCombobox<T>({ value, onChange, options, onSelect, label, placeholder, status, onRetry, className, maxLength }: {
  value: string;
  onChange: (value: string) => void;
  options: Array<SearchOption<T>>;
  onSelect: (result: T) => void;
  label: string;
  placeholder: string;
  status: string;
  onRetry?: () => void;
  className: string;
  maxLength?: number;
}) {
  const id = useId();
  const container = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const keyboardNavigation = useRef(false);
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const matchingIndex = options.findIndex((option) => option.id === selected);
  const activeIndex = Math.max(0, matchingIndex);
  const showPopup = open && value.trim().length > 0;
  const expanded = showPopup && options.length > 0;
  const optionId = (index: number) => `${id}-option-${index}`;

  useEffect(() => {
    if (!open) { return; }
    const closeOutside = (event: Event) => {
      if (container.current && !event.composedPath().includes(container.current)) { setOpen(false); }
    };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("focusin", closeOutside);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("focusin", closeOutside);
    };
  }, [open]);

  useLayoutEffect(() => {
    if (!expanded || !keyboardNavigation.current) { return; }
    const scrollbox = list.current;
    const item = scrollbox?.children[activeIndex];
    if (scrollbox && item) {
      const viewport = scrollbox.getBoundingClientRect();
      const row = item.getBoundingClientRect();
      if (row.bottom > viewport.bottom) { scrollbox.scrollTop += row.bottom - viewport.bottom; }
      if (row.top < viewport.top) { scrollbox.scrollTop += row.top - viewport.top; }
    }
  }, [activeIndex, expanded]);

  function choose(result: T) {
    setOpen(false);
    setSelected(null);
    onSelect(result);
  }

  function handleKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) { return; }
    if (event.key === "Escape" && open) {
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      return;
    }
    if (event.key === "Enter" && expanded) {
      const option = options[activeIndex];
      if (option) { event.preventDefault(); choose(option.result); }
      return;
    }
    if ((event.key !== "ArrowDown" && event.key !== "ArrowUp") || value.trim().length < 2) { return; }
    event.preventDefault();
    setOpen(true);
    keyboardNavigation.current = true;
    const lastIndex = options.length - 1;
    const nextIndex = event.key === "ArrowDown" ? (expanded ? Math.min(activeIndex + 1, lastIndex) : 0) : (expanded ? Math.max(activeIndex - 1, 0) : lastIndex);
    setSelected(options[nextIndex]?.id ?? null);
  }

  function clear() {
    onChange("");
    setSelected(null);
    input.current?.focus();
  }

  return (
    <div ref={container} className={`relative w-full ${className}`}>
      <Search aria-hidden="true" size={15} strokeWidth={1.5} absoluteStrokeWidth className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-muted" />
      <input
        ref={input}
        type="text"
        role="combobox"
        autoComplete="off"
        aria-autocomplete="list"
        aria-expanded={expanded}
        aria-controls={expanded ? `${id}-results` : undefined}
        aria-activedescendant={expanded ? optionId(activeIndex) : undefined}
        aria-label={label}
        value={value}
        maxLength={maxLength}
        onChange={(event) => { keyboardNavigation.current = false; setSelected(null); onChange(event.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onKeyDown={handleKey}
        placeholder={placeholder}
        className="w-full rounded-lg border border-control bg-surface-sunken py-2 ps-9 pe-10 text-xs text-foreground focus:border-focus"
      />
      {value && <button type="button" aria-label="Clear search" onClick={clear} className="absolute end-0 top-1/2 grid min-h-8 min-w-8 -translate-y-1/2 place-items-center rounded-md text-muted hover:text-foreground"><X aria-hidden="true" size={14} strokeWidth={1.5} absoluteStrokeWidth /></button>}
      <div className={showPopup && !expanded ? "elevated-popover absolute inset-x-0 top-full z-30 mt-1 rounded-[13px] border border-transparent bg-panel p-3 text-xs text-muted" : "sr-only"}>
        <p role="status">{showPopup && !expanded ? value.trim().length < 2 ? "Enter at least two characters." : status : null}</p>
        {showPopup && !expanded && onRetry && <button type="button" onClick={() => { input.current?.focus(); onRetry(); }} className="mt-1 min-h-6 font-semibold text-accent underline">Retry search</button>}
      </div>
      {expanded && <ul id={`${id}-results`} ref={list} role="listbox" aria-label={label} className="elevated-popover absolute inset-x-0 top-full z-30 mt-1 max-h-[min(20rem,45dvh)] overflow-y-auto overscroll-contain rounded-[13px] border border-transparent bg-panel p-1">
        {options.map((option, index) => (
          <li
            key={option.id}
            id={optionId(index)}
            role="option"
            aria-selected={index === activeIndex}
            onPointerEnter={(event) => {
              if (event.pointerType !== "mouse") { return; }
              keyboardNavigation.current = false;
              setSelected(option.id);
            }}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => choose(option.result)}
            className={`flex min-w-0 cursor-pointer items-start gap-2 rounded-lg px-2.5 py-2 ${index === activeIndex ? "bg-accent-selected outline-2 -outline-offset-2 outline-selection-edge forced-colors:[outline-color:Highlight]" : ""}`}
          >
            {option.image}
            <span className="min-w-0 flex-1">
              <span className="block text-xs font-medium wrap-anywhere text-foreground">{option.title}</span>
              <span className="block text-xs wrap-anywhere text-muted">{option.detail}</span>
            </span>
            <span className="shrink-0 rounded-sm bg-surface-muted px-1.5 py-0.5 text-[9px] uppercase text-muted">{option.kind}</span>
          </li>
        ))}
      </ul>}
    </div>
  );
}
