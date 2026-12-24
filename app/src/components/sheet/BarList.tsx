import { Hint, type HintSpec } from "./Hint";

export interface Bar {
  id: string;
  label: string;
  value: number;
  /** The value as it reads, when it is not a bare number. */
  text: string;
  hint?: Omit<HintSpec, "label">;
}

/** Parts of a total, largest first, each with a bar for its size. */
export function BarList({ bars }: { bars: readonly Bar[] }) {
  const largest = Math.max(...bars.map(({ value }) => value));
  return (
    <dl className="m-0 grid grid-cols-[minmax(0,auto)_minmax(40px,1fr)_auto] items-center gap-x-4 gap-y-2.5">
      {[...bars]
        .sort((a, b) => b.value - a.value)
        .map(({ id, label, value, text, hint }) => (
          <div key={id} className="contents">
            <dt className="flex min-w-0 items-center gap-2">
              {label}
              {hint ? <Hint inputId={id} spec={{ ...hint, label }} /> : null}
            </dt>
            <dd aria-hidden="true" className="m-0 h-2 rounded-sm bg-studio-fill">
              <span
                className="block h-full rounded-sm bg-ink-body"
                style={{ inlineSize: `${Math.max(0, (value / largest) * 100)}%` }}
              />
            </dd>
            <dd className="m-0 text-right font-semibold text-ink">{text}</dd>
          </div>
        ))}
    </dl>
  );
}
