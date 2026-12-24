/** A plain rule, or a labelled one ("or"), as between OAuth and the password form. */
export function Divider({ label }: { label?: string }) {
  if (!label) return <hr className="border-0 border-t border-rule m-0" />;
  return (
    <div className="flex items-center gap-3 text-tiny text-ink-3" role="separator">
      <span className="h-px flex-1 bg-rule" /> {label} <span className="h-px flex-1 bg-rule" />
    </div>
  );
}
