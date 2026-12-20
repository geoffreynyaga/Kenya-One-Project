import { useState } from "react";
import { Link } from "react-router-dom";
import {
  cadAssembly,
  cadManifest,
  cadOmission,
  cadMissing,
  type CadInput,
} from "../model/cad";
import { cadDrawing } from "../model/cadDrawing";
import { cadStep } from "../model/cadStep";
import { pointMass } from "../model/packaging";
import { useStudy } from "../state/StudyProvider";
import { Button } from "./controls";
import { downloadJson } from "./download";

function download(filename: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function CadExport(input: CadInput) {
  const { study } = useStudy();
  const [error, setError] = useState("");
  const missing = cadMissing(input.draft);
  const omitted = input.parts.filter(
    (p) => !pointMass(p) && cadOmission(input.draft, p)
  );
  const save = (format: "step" | "svg" | "json") => {
    setError("");
    try {
      const assembly = cadAssembly(input);
      const filename = study.name + "-draft." + format;
      if (format === "step")
        download(filename, cadStep(assembly), "model/step");
      if (format === "svg")
        download(
          filename,
          cadDrawing(input.geometry, assembly),
          "image/svg+xml"
        );
      if (format === "json")
        downloadJson(filename, cadManifest(study, assembly));
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Could not export this assembly."
      );
    }
  };
  return (
    <section
      aria-label="CAD export"
      className="border-t border-rule py-3 text-body"
    >
      <h2 className="m-0 text-body font-semibold">CAD export · DRAFT</h2>
      {missing.length ? (
        <p className="my-2 text-accent-dark">
          Confirm {missing.map((f) => f.label).join(", ")} in{" "}
          <Link
            className="underline"
            to={`/drones/${study.id}/${missing[0].step}`}
          >
            {missing[0].step === "layout" ? "Layout" : "Design"}
          </Link>{" "}
          to export.
        </p>
      ) : (
        <>
          <p className="my-2">
            STEP includes a faceted airframe and equipment boxes in mm. The plan
            shows propeller diameters. Keep the JSON for editable inputs and
            open checks.
          </p>
          {omitted.length > 0 && (
            <p className="my-2 text-accent-dark">
              Omitted until dimensions and positions are confirmed ·{" "}
              {omitted.map((p) => p.name).join(", ")}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => save("step")}>STEP assembly</Button>
            <Button onClick={() => save("svg")}>Plan SVG</Button>
            <Button onClick={() => save("json")}>Study + parts JSON</Button>
          </div>
          {error && (
            <p role="alert" className="text-accent-dark">
              {error}
            </p>
          )}
        </>
      )}
    </section>
  );
}
