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
import { ChooseProfile } from "../ui/ChooseProfile";
import { FigureNote } from "../ui/DragPart";
import { EntryRow } from "../ui/EntryRow";
import { RangeFigure } from "../ui/RangeFigure";
import { SheetFrame, Unavailable } from "../ui/SheetFrame";

const km = (value: number | null) =>
  value === null ? null : `${toText(value)} km`;

export function RangeStep() {
  const { study, starts, update } = useStudy();
  const { draft } = study;
  const range = rangeSummary(draft);
  const drawn = rangeSummary(starts.preview);
  const travels = hasPhase(draft, "outbound");
  const returns = hasPhase(draft, "return");
  const profileKnown = phasesOf(draft).length > 0;

  let figure = (
    <Unavailable>Enter the outbound distance to draw the route.</Unavailable>
  );
  if (!profileKnown)
    figure = <ChooseProfile />;
  else if (!travels)
    figure = (
      <Unavailable>
        This flight stays near launch, so there is no distance to a site. Its
        length is set by time.
      </Unavailable>
    );
  else if (drawn.outboundKm !== null)
    figure = (
      <>
        <RangeFigure
          outboundKm={drawn.outboundKm}
          returnKm={drawn.returnKm}
          returns={returns}
          onOutbound={(distance) =>
            update((current) => ({
              ...current,
              draft: writeChoices(current.draft, {
                [OUTBOUND_KM.id]: toText(distance),
              }),
            }))
          }
        />
        <FigureNote provisional={range.totalKm === null}>
          Drag the site to set how far out it is.
        </FigureNote>
      </>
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
