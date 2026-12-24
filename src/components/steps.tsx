export function Steps({ now, of }: { now: number; of: number }) {
  return (
    <div className="flex items-center gap-3">
      <span>
        Step {now} of {of}
      </span>
      <span aria-hidden className="flex gap-1.5">
        {Array.from({ length: of }, (_, i) => (
          <span key={i} className={`h-1.5 w-11 rounded-full ${i < now ? "bg-button" : "bg-brand-strong"}`} />
        ))}
      </span>
    </div>
  );
}
