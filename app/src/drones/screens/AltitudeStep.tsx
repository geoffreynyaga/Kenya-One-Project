import {
  ALTITUDE_UNIT,
  altitudeProfile,
  altitudeUnit,
  CEILING,
  CEILING_DATUM,
  convertAltitudes,
  CRUISE_ALTITUDES,
  CRUISE_DATUM,
  heightLabel,
  LAUNCH_ELEVATION,
  type AltitudeUnit,
} from "../model/altitudeFields";
import { readChoice, writeChoices, type ChoiceField } from "../model/fields";
import { useStudy } from "../state/StudyProvider";
import { AltitudeFigure } from "../ui/AltitudeFigure";
import { ChooseProfile } from "../ui/ChooseProfile";
import { Notice } from "../ui/controls";
import { EntryRow } from "../ui/EntryRow";
import { Segmented } from "../ui/Segmented";
import { SheetFrame, Unavailable } from "../ui/SheetFrame";

export function AltitudeStep() {
  const { study, update } = useStudy();
  const { draft } = study;
  const unit = altitudeUnit(draft);
  const profile = altitudeProfile(draft);
  const write = (changes: Record<string, string>) =>
    update((current) => ({
      ...current,
      draft: writeChoices(current.draft, changes),
    }));
  const datum = (field: ChoiceField) => (
    <Segmented
      field={field}
      value={readChoice(draft, field)}
      onChange={(value) => write({ [field.id]: value })}
    />
  );

  const known = profile.phases
    .map(({ heightM }) => heightM)
    .filter((height) => height !== null);
  const complete =
    known.length > 0 && known.length === profile.phases.length;
  const drawable =
    known.some((height) => height > 0) || (profile.ceilingM ?? 0) > 0;

  let figure = (
    <Unavailable>
      Enter a height and what it is measured from to draw the side view. A
      height above sea level also needs the launch elevation.
    </Unavailable>
  );
  if (profile.phases.length === 0) figure = <ChooseProfile />;
  else if (drawable) figure = <AltitudeFigure profile={profile} unit={unit} />;

  return (
    <SheetFrame
      step="altitude"
      title="Altitude"
      summary={[
        {
          label: "Highest level flight",
          value: complete
            ? `${heightLabel(Math.max(...known), unit)} above launch`
            : null,
        },
        {
          label: "Maximum",
          value:
            profile.ceilingM === null
              ? null
              : `${heightLabel(profile.ceilingM, unit)} above launch`,
        },
      ]}
      rail={
        <>
          <Segmented
            field={ALTITUDE_UNIT}
            value={unit}
            onChange={(value) =>
              write(convertAltitudes(draft, value as AltitudeUnit))
            }
          />
          <EntryRow field={LAUNCH_ELEVATION} unit={unit} />
          <div className="mt-2 border-t border-rule-soft pt-2">
            <EntryRow field={CEILING} unit={unit} />
            {datum(CEILING_DATUM)}
          </div>
          <div className="mt-2 border-t border-rule-soft pt-2">
            {datum(CRUISE_DATUM)}
            {profile.phases.map(({ id }) => (
              <EntryRow key={id} field={CRUISE_ALTITUDES[id]} unit={unit} />
            ))}
          </div>
        </>
      }
    >
      {profile.conflicts.map((message) => (
        <div key={message} className="mb-3">
          <Notice>{message}</Notice>
        </div>
      ))}
      {figure}
    </SheetFrame>
  );
}
