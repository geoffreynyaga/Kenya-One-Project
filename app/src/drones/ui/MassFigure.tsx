import { toText } from "../model/fields";
import type { MassItem } from "../model/sizing";

/** Each part of the takeoff mass as a bar against the largest one. */
export function MassFigure({ items }: { items: MassItem[] }) {
  const total = items.reduce((sum, { kg }) => sum + kg, 0);
  const largest = Math.max(...items.map(({ kg }) => kg));
  return (
    <table className="w-full max-w-[860px] border-collapse">
      <caption className="mb-3 text-left text-lead font-semibold text-ink">
        Where the mass goes
      </caption>
      <tbody>
        {items.map(({ label, kg }) => (
          <tr key={label}>
            <th
              scope="row"
              className="w-[110px] py-2 text-left text-copy font-normal text-ink-body"
            >
              {label}
            </th>
            <td className="py-2" aria-hidden="true">
              <div
                className="h-4 rounded-sm bg-ink"
                style={{ width: `${(kg / largest) * 100}%` }}
              />
            </td>
            <td className="w-[150px] whitespace-nowrap py-2 pl-4 text-right text-copy text-ink">
              {toText(kg, 2)} kg
              <span className="ml-3 inline-block w-[42px] text-ink-muted">
                {Math.round((kg / total) * 100)}%
              </span>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
