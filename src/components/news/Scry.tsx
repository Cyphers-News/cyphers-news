"use client";

import n from "./news.module.css";

/**
 * News's search, in the masthead: a scrying glass with an eye that opens
 * while it is in use. It does what the shared SearchPill does (words find
 * what holds them all, a whole number finds a value; what it searches is
 * the page's business), in News's own look.
 */
export function Scry({ value, onChange, placeholder, label }: { value: string; onChange: (v: string) => void; placeholder: string; label: string }) {
  return (
    <label className={n.scry}>
      <svg viewBox="0 0 32 32" fill="none" aria-hidden="true" className={n.eye}>
        <path d="M2.5 16C6.5 9.2 10.8 6.6 16 6.6S25.5 9.2 29.5 16c-4 6.8-8.3 9.4-13.5 9.4S6.5 22.8 2.5 16Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
        <circle cx="16" cy="16" r="5.2" stroke="currentColor" strokeWidth="1.6" className={n.iris} />
        <circle cx="16" cy="16" r="1.9" fill="currentColor" className={n.pupil} />
      </svg>
      <input type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={label} autoComplete="off" spellCheck={false} enterKeyHint="search" />
      {value && (
        <button type="button" className={n.scryClear} aria-label="Clear the search" onClick={() => onChange("")}>
          ×
        </button>
      )}
    </label>
  );
}
