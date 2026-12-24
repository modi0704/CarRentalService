/** Two or three options next to each other. The chosen one is colored. */
export function Pick<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: Partial<Record<T, string>>;
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="grid auto-cols-fr grid-flow-col gap-1 rounded-field border border-line p-1">
      {(Object.entries(options) as [T, string][]).map(([key, text]) => (
        <button
          key={key}
          type="button"
          aria-pressed={key === value}
          onClick={() => onChange(key)}
          className="min-h-11 rounded-[0.5rem] text-row font-semibold text-grey hover:bg-page aria-pressed:bg-brand-soft aria-pressed:text-brand-strong"
        >
          {text}
        </button>
      ))}
    </div>
  );
}
