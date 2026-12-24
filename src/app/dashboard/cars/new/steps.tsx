export function Steps({ now }: { now: 1 | 2 }) {
  return (
    <div className="flex items-center gap-3">
      <span>Step {now} of 2</span>
      <span aria-hidden className="flex w-24 gap-1.5">
        {[1, 2].map((step) => (
          <span key={step} className={`h-1.5 flex-1 rounded-full ${step <= now ? "bg-yellow-500" : "bg-blue-700"}`} />
        ))}
      </span>
    </div>
  );
}
