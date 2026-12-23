import { useState } from "react";
import { cadAssembly, cadManifest, type CadInput } from "../model/cad";
import { cadDrawing } from "../model/cadDrawing";
import { cadStep } from "../model/cadStep";
import { useStudy } from "../state/StudyProvider";
import { Button } from "./controls";
import { downloadJson } from "./download";
import { PanelSection } from "./StepFrame";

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
    <PanelSection
      title="Airframe and equipment · DRAFT"
      hint={{
        label: "Airframe and equipment files",
        body: "STEP holds the smooth outside of the airframe, the spar, the booms and the equipment boxes, in mm. The plan adds propeller diameters. The JSON keeps editable inputs and open checks.",
      }}
    >
      <div className="flex flex-col gap-2">
        <Button onClick={() => save("step")}>STEP assembly</Button>
        <Button onClick={() => save("svg")}>Plan SVG</Button>
        <Button onClick={() => save("json")}>Study + parts JSON</Button>
      </div>
      {error && (
        <p role="alert" className="mb-0 mt-2 text-accent-dark">
          {error}
        </p>
      )}
    </PanelSection>
  );
}
