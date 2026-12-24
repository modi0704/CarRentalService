/**
 * Two or more options to pick one from, all visible. Fields that belong to one
 * option are shown with CSS (see the booking rules form), so everything also works on a slow
 * phone where the page's scripts haven't loaded yet.
 */
export function Choice<T extends string>({
  name,
  label,
  options,
  defaultValue,
}: {
  name: string;
  label: string;
  options: Record<T, string>;
  defaultValue: string;
}) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-row font-semibold">{label}</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {(Object.entries(options) as [T, string][]).map(([key, text]) => (
          <label
            key={key}
            className="flex min-h-12 items-center gap-3 rounded-field border border-field px-3.5 py-2 has-checked:border-blue-700 has-checked:bg-blue-100 has-checked:font-semibold"
          >
            <input
              type="radio"
              name={name}
              value={key}
              defaultChecked={key === defaultValue}
              className="size-5 shrink-0 accent-blue-700"
            />
            {text}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
