/** Label on the left, value on the right. Empty ones are left out. */
export const Lines = ({ of }: { of: Record<string, string> }) => (
  <dl className="space-y-2 text-row">
    {Object.entries(of).map(
      ([label, value]) =>
        value && (
          <div key={label} className="flex justify-between gap-4">
            <dt className="shrink-0 text-grey">{label}</dt>
            <dd className="min-w-0 text-right font-semibold break-words">{value}</dd>
          </div>
        ),
    )}
  </dl>
);
