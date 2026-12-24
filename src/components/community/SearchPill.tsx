"use client";

import s from "./chart.module.css";

/**
 * One pill of a search box, shared by News and Legion, where it sits in the
 * page heading's empty right-hand side (`className` sizes it there). Words
 * find what contains them all, a whole number finds a value; what it
 * searches is the page's business, so the placeholder and the label come
 * from it.
 */
export function SearchPill({ value, onChange, placeholder, label, className = "" }: { value: string; onChange: (v: string) => void; placeholder: string; label: string; className?: string }) {
  return (
    <label className={`${s.search} ${className}`}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
        <circle cx="11" cy="11" r="7" />
        <path d="m20 20-3.5-3.5" />
      </svg>
      <input type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={label} autoComplete="off" spellCheck={false} enterKeyHint="search" />
      {value && (
        <button type="button" className={s.clear} aria-label="Clear the search" onClick={() => onChange("")}>
          ×
        </button>
      )}
    </label>
  );
}
