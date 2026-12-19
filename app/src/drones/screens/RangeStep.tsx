import { Link } from "react-router-dom";

import { toText, writeChoices } from "../model/fields";
import { hasPhase, phasesOf } from "../model/missionFields";
import {
  OUTBOUND_KM,
  PACK,
  rangeSummary,
  RETURN_KM,
} from "../model/rangeFields";
import { useStudy } from "../state/StudyProvider";
import { ChoiceRows } from "../ui/ChoiceRows";
import { Button } from "../ui/controls";
import { EntryRow } from "../ui/EntryRow";
import { RangeFigure } from "../ui/RangeFigure";
import { SheetFrame, Unavailable } from "../ui/SheetFrame";

const km = (value: number | null) =>
  value === null ? null : `${toText(value)} km`;

export function RangeStep() {
  const { study, update } = useStudy();
  const { draft } = study;
  const range = rangeSummary(draft);
  const travels = hasPhase(draft, "outbound");
  const returns = hasPhase(draft, "return");
  const profileKnown = phasesOf(draft).length > 0;

  let figure = (
    <Unavailable>Enter the outbound distance to draw the route.</Unavailable>
  );
  if (!profileKnown)
    figure = (
      <Unavailable>
        <Link
          to={`/drones/${study.id}/mission`}
          className="text-accent-dark underline"
        >
          Choose a flight profile
        </Link>{" "}
        first. It decides which legs this flight has.
      </Unavailable>
    );
  else if (!travels)
    figure = (
      <Unavailable>
        This flight stays near launch, so there is no distance to a site. Its
        length is set by time.
      </Unavailable>
    );
  else if (range.outboundKm !== null)
    figure = (
      <RangeFigure
        outboundKm={range.outboundKm}
        returnKm={range.returnKm}
        returns={returns}
      />
    );

  return (
    <SheetFrame
      step="range"
      title="Range"
      summary={[
        { label: "Distance flown", value: km(range.totalKm) },
        { label: "Farthest the site can be", value: km(range.farthestSiteKm) },
      ]}
      rail={
        <>
          {travels ? <EntryRow field={OUTBOUND_KM} /> : null}
          {returns ? (
            <>
              <EntryRow field={RETURN_KM} />
              {range.outboundKm !== null && range.returnKm === null ? (
                <div className="px-[18px] pb-3">
                  <Button
                    className="w-full"
                    onClick={() =>
                      update((current) => ({
                        ...current,
                        draft: writeChoices(current.draft, {
                          [RETURN_KM.id]:
                            current.draft.choices[OUTBOUND_KM.id],
                        }),
                      }))
                    }
                  >
                    Return by the same route
                  </Button>
                </div>
              ) : null}
              <ChoiceRows field={PACK} />
            </>
          ) : null}
          {profileKnown && !travels ? (
            <p className="m-0 px-[18px] py-3 text-value leading-[1.5] text-ink-muted">
              No distance is needed for this profile.
            </p>
          ) : null}
        </>
      }
    >
      {figure}
    </SheetFrame>
  );
}
