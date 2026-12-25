import type { EnergyResult } from "../model/energy";

const FILLS: Record<string, string> = {
  outbound: "bg-ink",
  station: "bg-ink-muted",
  return: "bg-series-compare",
};

const wattHours = (value: number) => `${Math.round(value)} Wh`;

/** Energy each charge gives up, phase by phase, against what it holds. */
export function BatteryFigure({ result }: { result: EnergyResult }) {
  const { packs, usableWh, reserveWh } = result;
  const most = Math.max(1, usableWh, ...packs.map(({ drawnWh }) => drawnWh));
  const share = (value: number) => `${(value / most) * 100}%`;
  return (
    <div className="flex flex-col gap-7">
      {packs.map(({ phases, drawnWh }, index) => (
        <div key={phases[0].id}>
          <p className="m-0 mb-3 text-copy text-ink-body">
            {packs.length > 1 ? `Charge ${index + 1}: ` : ""}
            {wattHours(drawnWh)} used of {wattHours(usableWh)} usable
          </p>
          <div aria-hidden="true" className="relative pb-7">
            <div className="flex h-9 overflow-hidden rounded-md bg-studio-fill">
              {phases.map(({ id, totalWh }) => (
                <span
                  key={id}
                  className={FILLS[id]}
                  style={{ width: share(totalWh) }}
                />
              ))}
            </div>
            {reserveWh > 0 ? (
              <span
                className="absolute -top-1.5 bottom-0 border-l-2 border-dashed border-ink"
                style={{ left: share(usableWh - reserveWh) }}
              >
                <span className="absolute bottom-0 right-2 whitespace-nowrap text-small text-ink-body">
                  Reserve starts
                </span>
              </span>
            ) : null}
            <span
              className="absolute -top-1.5 bottom-0 border-l-2 border-ink"
              style={{ left: share(usableWh) }}
            />
          </div>
          <ul className="m-0 mt-2 flex list-none flex-wrap gap-x-6 gap-y-1.5 p-0 text-copy text-ink-body">
            {phases.map(({ id, label, totalWh }) => (
              <li key={id} className="flex items-center gap-2">
                <span className={`h-3 w-3 ${FILLS[id]}`} />
                {label}
                <span className="text-ink">{wattHours(totalWh)}</span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
