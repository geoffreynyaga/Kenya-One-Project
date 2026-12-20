import { useAtomValue } from "jotai";
import { useMemo } from "react";
import { Link } from "react-router-dom";

import { cadAssembly, cadMissing, cadOmission } from "../model/cad";
import { cadDrawing } from "../model/cadDrawing";
import { geometryOf } from "../model/designFields";
import { equipment, setupId } from "../model/equipment";
import { clashes, pointMass } from "../model/packaging";
import { exportStudy } from "../model/revisions";
import { assemblyAtom } from "../state/studySession";
import { useStudy } from "../state/StudyProvider";
import { CadExport } from "../ui/CadExport";
import { Button, Todo } from "../ui/controls";
import { downloadJson } from "../ui/download";
import { PanelSection, StepFrame } from "../ui/StepFrame";
import { Unavailable } from "../ui/Unavailable";

/** The drawing that leaves the app, and the files it comes in. */
export function ExportStep() {
  const { study } = useStudy();
  const { draft } = study;
  const result = useAtomValue(assemblyAtom);
  const input = useMemo(() => {
    const ok = result.status === "ok" ? result : null;
    const geometry = geometryOf(draft);
    const parts = equipment(draft, geometry, ok);
    return {
      draft,
      geometry,
      parts,
      issues: [
        ...clashes(draft, geometry, parts).map(({ message }) => message),
        ...(draft.choices.equipmentSetup === setupId(draft)
          ? []
          : ["Equipment setup needs confirmation."]),
        ...(ok
          ? ok.evidence
              .filter(({ finding }) => finding !== "met")
              .map(({ label, detail }) => `${label} · ${detail}`)
          : ["Mass, energy and flight checks unresolved."]),
      ],
    };
  }, [draft, result]);
  const missing = cadMissing(draft);
  const omitted = input.parts.filter(
    (part) => !pointMass(part) && cadOmission(draft, part)
  );
  const drawing = useMemo(
    () =>
      missing.length ? null : cadDrawing(input.geometry, cadAssembly(input)),
    [input, missing.length]
  );

  const links = [...new Set(missing.map(({ step }) => step))];
  return (
    <StepFrame
      step="export"
      title="Export"
      alerts={
        omitted.length && !missing.length ? (
          <Todo>
            Left out until sizes and positions are confirmed in{" "}
            <Link
              className="text-accent-dark underline"
              to={`/drones/${study.id}/equipment`}
            >
              Equipment
            </Link>
            : {omitted.map(({ name }) => name).join(", ")}.
          </Todo>
        ) : null
      }
      after={
        <>
          {drawing ? <CadExport {...input} /> : null}
          <PanelSection
            title="Whole study"
            hint={{
              label: "Whole study",
              body: "One file with every entry and every kept revision. Import it from the list of studies to continue in another browser.",
            }}
          >
            <Button
              className="w-full"
              onClick={() =>
                downloadJson(`${study.name}.json`, exportStudy(study))
              }
            >
              Export study
            </Button>
          </PanelSection>
        </>
      }
    >
      {drawing ? (
        <img
          alt="Plan drawing of the airframe and its equipment"
          className="block w-full rounded-lg shadow-panel"
          src={`data:image/svg+xml;utf8,${encodeURIComponent(drawing)}`}
        />
      ) : (
        <Unavailable>
          <p className="m-0 mb-4">
            A drawing needs {missing.map(({ label }) => label).join(", ")}.
          </p>
          {links.map((step) => (
            <Link
              key={step}
              className="mx-2 text-accent-dark"
              to={`/drones/${study.id}/${step}`}
            >
              {step === "layout" ? "Go to Layout" : "Go to Design"}
            </Link>
          ))}
        </Unavailable>
      )}
    </StepFrame>
  );
}
