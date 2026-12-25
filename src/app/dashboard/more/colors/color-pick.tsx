import { useId } from "react";
import { FieldNote } from "@/components/field";
import { SmallIcon } from "@/components/small-icon";
import { contrast } from "@/lib/shop/look";

/** Round color buttons, and one to pick any other color. An empty value is the first one. */
export function ColorPick({
  name,
  label,
  first,
  colors,
  value,
  onChange,
  error,
}: {
  name: string;
  label: string;
  /** What an empty value means, and the color it gives. */
  first: { text: string; color: string };
  colors: Record<string, string>;
  value: string;
  onChange: (value: string) => void;
  error?: string;
}) {
  const note = useId();
  const own = value !== "" && !Object.hasOwn(colors, value);
  const swatches = [["", first.text, first.color], ...Object.entries(colors).map(([color, text]) => [color, text, color])];
  return (
    <fieldset aria-describedby={error ? note : undefined} data-invalid={error ? "" : undefined}>
      <legend className="mb-2 text-row font-semibold">
        {label}: <span className="font-normal text-grey">{own ? "Your own color" : (colors[value] ?? first.text)}</span>
      </legend>
      <div className="flex flex-wrap gap-2.5">
        {swatches.map(([key, text, color]) => (
          <label
            key={key}
            title={text}
            style={{ backgroundColor: color }}
            className="grid size-11 cursor-pointer place-items-center rounded-full border border-ink/15 outline-offset-2 has-checked:outline-3 has-checked:outline-ink has-focus-visible:outline-3 has-focus-visible:outline-blue-700"
          >
            <input
              type="radio"
              name={name}
              value={key}
              checked={key === value}
              onChange={() => onChange(key)}
              aria-label={text}
              className="sr-only"
            />
            {key === value && <Check on={color} />}
          </label>
        ))}
        <label
          title="Another color"
          style={own ? { backgroundColor: value } : undefined}
          className={`relative grid size-11 cursor-pointer place-items-center overflow-clip rounded-full border outline-offset-2 has-focus-visible:outline-3 has-focus-visible:outline-blue-700 ${
            own ? "border-ink/15 outline-3 outline-ink" : "border-dashed border-field text-grey"
          }`}
        >
          <input
            type="color"
            aria-label={`Another color. ${label}`}
            value={value || first.color}
            onChange={(e) => onChange(e.target.value)}
            className="absolute inset-0 size-full cursor-pointer opacity-0"
          />
          {own ? (
            <>
              <input type="hidden" name={name} value={value} />
              <Check on={value} />
            </>
          ) : (
            <SmallIcon name="plus" className="size-4" />
          )}
        </label>
      </div>
      <FieldNote id={note} error={error} />
    </fieldset>
  );
}

const Check = ({ on }: { on: string }) => (
  <SmallIcon name="check" className={`size-5 ${contrast(on, "#ffffff") >= 3 ? "text-white" : "text-ink"}`} />
);
