/** Grey shapes in the place of the content while it loads. */
export function Loading({ rows = 3 }: { rows?: number }) {
  return (
    <div className="rounded-card border border-line bg-white p-5">
      <span className="sr-only" role="status">
        Loading
      </span>
      <div aria-hidden className="animate-pulse space-y-5">
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="space-y-2">
            <div className="h-4 w-32 rounded-full bg-line" />
            <div className="h-10 rounded-field bg-page" />
          </div>
        ))}
      </div>
    </div>
  );
}
