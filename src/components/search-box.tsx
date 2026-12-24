import { SmallIcon } from "./small-icon";

export function SearchBox({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="relative">
      <SmallIcon name="search" className="pointer-events-none absolute top-3.5 left-3.5 size-5 text-grey" />
      <input
        type="search"
        aria-label={label}
        placeholder={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        className="h-12 w-full rounded-field border border-field bg-white pr-3.5 pl-11 text-body placeholder:text-grey"
      />
    </div>
  );
}
