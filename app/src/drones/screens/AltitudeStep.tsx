import { M_PER_FT } from "../../domain/constants";
import {
  ALTITUDE_UNIT,
  altitudeEntry,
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
import {
  readChoice,
  toText,
  writeChoices,
  type ChoiceField,
  type NumberField,
} from "../model/fields";
import { useStudy } from "../state/StudyProvider";
import { AltitudeFigure } from "../ui/AltitudeFigure";
import { ChooseProfile } from "../ui/ChooseProfile";
import { Notice } from "../ui/controls";
import { EntryRow } from "../ui/EntryRow";
import { Segmented } from "../ui/Segmented";
import { PanelSection, StepFrame } from "../ui/StepFrame";
import { Unavailable } from "../ui/Unavailable";

export function AltitudeStep() {
  const { study, starts, update } = useStudy();
  const { draft } = study;
  const unit = altitudeUnit(draft);
  const profile = altitudeProfile(draft);
  const drawn = altitudeProfile(starts.preview);
  const write = (changes: Record<string, string>) =>
    update((current) => ({
      ...current,
      draft: writeChoices(current.draft, changes),
    }));
  const datum = (field: ChoiceField) => (
    <Segmented
      field={field}
      value={readChoice(draft, field)}
      start={starts.byId.get(field.id)}
      onChange={(value) => write({ [field.id]: value })}
    />
  );
  /** Enters a height above launch against the reference the study uses. */
  const setHeight = (field: NumberField, from: ChoiceField, heightM: number) =>
    write({ [field.id]: toText(altitudeEntry(starts.preview, from, heightM)) });

  const known = profile.phases
    .map(({ heightM }) => heightM)
    .filter((height) => height !== null);
  const complete =
    known.length > 0 && known.length === profile.phases.length;
  const drawable =
    drawn.phases.some(({ heightM }) => (heightM ?? 0) > 0) ||
    (drawn.ceilingM ?? 0) > 0;

  let figure = (
    <Unavailable>
      Enter a height and what it is measured from to draw the side view. A
      height above sea level also needs the launch elevation.
    </Unavailable>
  );
  if (profile.phases.length === 0) figure = <ChooseProfile />;
  else if (drawable)
    figure = (
      <AltitudeFigure
        profile={drawn}
        unit={unit}
        onElevation={(metres) =>
          write({
            [LAUNCH_ELEVATION.id]: toText(
              unit === "ft" ? metres / M_PER_FT : metres
            ),
          })
        }
        onCeiling={(heightM) => setHeight(CEILING, CEILING_DATUM, heightM)}
        onPhase={(id, heightM) =>
          setHeight(CRUISE_ALTITUDES[id], CRUISE_DATUM, heightM)
        }
      />
    );

  return (
    <StepFrame
      step="altitude"
      title="Altitude"
      bleed={profile.phases.length > 0 && drawable}
      alerts={
        profile.conflicts.length
          ? profile.conflicts.map((message) => (
              <Notice key={message}>{message}</Notice>
            ))
          : null
      }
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
          <div className="mt-2 border-t border-studio-fill pt-2">
            <EntryRow field={CEILING} unit={unit} />
            {datum(CEILING_DATUM)}
          </div>
          <div className="mt-2 border-t border-studio-fill pt-2">
            {datum(CRUISE_DATUM)}
            {profile.phases.map(({ id }) => (
              <EntryRow key={id} field={CRUISE_ALTITUDES[id]} unit={unit} />
            ))}
          </div>
        </>
      }
      after={
        drawable ? (
          <PanelSection>
            <p className="m-0 text-small text-ink-muted">
              Drag the aircraft, the launch point or the maximum line. Heights
              above ground assume level ground at the launch elevation, and
              vertical spacing is illustrative.
            </p>
          </PanelSection>
        ) : null
      }
    >
      {figure}
    </StepFrame>
  );
}
