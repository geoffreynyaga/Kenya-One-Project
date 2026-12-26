/*
 * MIT License
 *
 * Copyright (c) 2020 KENYA ONE PROJECT
 */

import { crewedPropulsionAtom } from "../../domain/atoms";
import { useAtomValue } from "jotai";
import { ElectricSizing, PropulsionChoice } from "./ElectricSizing";
import { keepPreviousData, skipToken, useQuery } from "@tanstack/react-query";

import { getCalculationClient } from "../../api/client";
import { MtowSizingError } from "../../api/mtowSizing";
import { WeightChart } from "../../components/chart/WeightChart";
import { SheetFrame } from "../../components/sheet/SheetFrame";
import { usePersistentValue } from "../../hooks/usePersistentState";
import InitialValues from "./InitialValues";
import {
  DEFAULT_METHOD,
  isMethodName,
  solvedMethods,
  type MethodName,
} from "./methods";
import { CarryForward, MethodList } from "./VariantsRail";
import { useMtowSheet } from "./useMtowSheet";

const pounds = (value: number) =>
  `${Math.round(value).toLocaleString("en-US")} lb`;

export default function MTOWSizing() {
  const { electric } = useAtomValue(crewedPropulsionAtom);
  return electric ? <ElectricSizing stage="mtow" /> : <FuelMTOWSizing />;
}

function FuelMTOWSizing() {
  const { values, setField, errors, request } = useMtowSheet();
  const [storedPrimary, setPrimary] = usePersistentValue<MethodName>(
    "kenya-one:mtow:primaryMethod",
    DEFAULT_METHOD
  );
  const chosen = isMethodName(storedPrimary) ? storedPrimary : DEFAULT_METHOD;

  const query = useQuery({
    queryKey: ["mtow-sizing", request],
    queryFn: request
      ? () => getCalculationClient().mtowSizing(request)
      : skipToken,
    staleTime: 5 * 60 * 1000,
    retry: 1,
    refetchOnWindowFocus: false,
    placeholderData: keepPreviousData,
  });

  const fieldErrors =
    request && query.error instanceof MtowSizingError
      ? query.error.fieldErrors
      : errors;
  const data = !request || query.error ? undefined : query.data;
  const methods = data ? solvedMethods(data) : [];
  const weights = methods.map(({ weight }) => weight);
  const spread = Math.max(...weights) - Math.min(...weights);

  let title = "Takeoff weight";
  if (methods.length > 1)
    title = `${
      ["", "", "Two", "Three", "Four"][methods.length]
    } methods land within ${pounds(spread)}`;
  else if (methods.length)
    title = `${methods[0].name} gives ${pounds(methods[0].weight)}`;

  return (
    <SheetFrame
      title={title}
      note="Each line shows what a method calculates from a guessed weight. The answer is where it meets the dotted line."
      attention={
        data && request ? (
          <CarryForward
            data={data}
            methods={methods}
            chosen={chosen}
            mission={{
              designRangeKm: request.range,
              passengerCount: request.pax,
              pilotCount: request.crew,
              propEfficiencyCruise: request.propellerEfficiency,
              cargoPayloadLb: request.payloadLb ?? 0,
              cruiseAltitudeFt: request.altitude,
              aspectRatio: request.aspectRatio,
              ...(request.cruiseSpeedKnots !== undefined
                ? { cruiseSpeedKnots: request.cruiseSpeedKnots }
                : {}),
              ...(request.sfc !== undefined ? { cruiseSfc: request.sfc } : {}),
            }}
          />
        ) : null
      }
      results={[]}
      beforeEntries={
        methods.length ? (
          <MethodList methods={methods} chosen={chosen} onChoose={setPrimary} />
        ) : null
      }
      entries={
        <>
          <PropulsionChoice />
          <InitialValues
            errors={fieldErrors}
            setField={setField}
            values={values}
          />
        </>
      }
    >
      {methods.length ? (
        <WeightChart
          methods={methods}
          guesses={data?.wtoGuess ?? []}
          chosen={chosen}
        />
      ) : null}
      {!request ? (
        <p className="m-0">Correct the mission entries to see the weight.</p>
      ) : null}
      {request && query.error ? (
        <p
          role="alert"
          className="m-0 rounded-lg bg-accent-wash px-5 py-4 text-accent-dark"
        >
          {query.error instanceof MtowSizingError
            ? query.error.message
            : "The weight could not be calculated. Change an entry to try again."}
        </p>
      ) : null}
      {data && !methods.length ? (
        <p
          role="alert"
          className="m-0 rounded-lg bg-accent-wash px-5 py-4 text-accent-dark"
        >
          No method finds a weight that carries this mission. Shorten the range
          or carry fewer people.
        </p>
      ) : null}
    </SheetFrame>
  );
}
