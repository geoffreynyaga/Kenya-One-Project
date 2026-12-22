import { readChoice, toText, writeChoices } from "../model/fields";
import { phasesOf } from "../model/missionFields";
import {
  asksStationTime,
  convertTimes,
  durationLabel,
  REQUIRED_TIME,
  STATION_TIME,
  TIME_MEASURE,
  TIME_UNIT,
  timeRequirement,
  timeUnit,
  type TimeUnit,
} from "../model/timeFields";
import { useStudy } from "../state/StudyProvider";
import { ChoiceRows } from "../ui/ChoiceRows";
import { ChooseProfile } from "../ui/ChooseProfile";
import { ClockFigure } from "../ui/ClockFigure";
import { Notice } from "../ui/controls";
import { EntryRow } from "../ui/EntryRow";
import { Segmented } from "../ui/Segmented";
import { SheetFrame, Unavailable } from "../ui/SheetFrame";

const CAPTIONS = {
  endurance: "airborne, at least",
  station: "on station, at least",
  deadline: "whole flight, at most",
};

export function TimeStep() {
  const { study, update } = useStudy();
  const { draft } = study;
  const unit = timeUnit(draft);
  const time = timeRequirement(draft);
  const measure = readChoice(draft, TIME_MEASURE);

  let figure = (
    <Unavailable>Enter a time and choose what it limits.</Unavailable>
  );
  if (phasesOf(draft).length === 0) figure = <ChooseProfile />;
  else if (time.measure && time.requiredMin !== null)
    figure = (
      <ClockFigure
        minutes={time.requiredMin}
        caption={CAPTIONS[time.measure]}
      />
    );

  const summary = [
    {
      label: "Required time",
      value:
        time.measure && time.requiredMin !== null
          ? durationLabel(time.requiredMin)
          : null,
    },
  ];
  if (measure === "deadline")
    summary.push(
      {
        label: "Left for travel",
        value: time.travelMin === null ? null : durationLabel(time.travelMin),
      },
      {
        label: "Ground speed needed",
        value:
          time.groundSpeedKmh === null
            ? null
            : `${toText(time.groundSpeedKmh, 1)} km/h`,
      }
    );

  return (
    <SheetFrame
      step="time"
      title="Time"
      summary={summary}
      rail={
        <>
          <Segmented
            field={TIME_UNIT}
            value={unit}
            onChange={(value) =>
              update((current) => ({
                ...current,
                draft: writeChoices(
                  current.draft,
                  convertTimes(current.draft, value as TimeUnit)
                ),
              }))
            }
          />
          <EntryRow field={REQUIRED_TIME} unit={unit} />
          <ChoiceRows field={TIME_MEASURE} />
          {asksStationTime(draft) ? (
            <EntryRow field={STATION_TIME} unit={unit} />
          ) : null}
        </>
      }
    >
      {time.conflicts.map((message) => (
        <div key={message} className="mb-3">
          <Notice>{message}</Notice>
        </div>
      ))}
      {figure}
    </SheetFrame>
  );
}
