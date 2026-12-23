import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useNavigate } from "react-router-dom";

import { BODY_SHAPE } from "../model/designFields";
import { designsFor, type ExistingDesign } from "../model/designs";
import type { ChoiceField } from "../model/fields";
import { createStudy } from "../model/study";
import { studyKeys } from "../state/studyKeys";
import { getStudyStore } from "../storage/studyStore";
import { Button, Notice } from "../ui/controls";
import { DesignPicker } from "../ui/DesignPicker";
import { Segmented } from "../ui/Segmented";
import { StudyHeader } from "../ui/StudyHeader";
import { NameForm } from "./NameForm";

const START: ChoiceField = {
  id: "start-from",
  kind: "choice",
  label: "Start from",
  step: "create",
  hint: "An existing design fills in the entries it has figures for.",
  options: [
    { value: "empty", label: "An empty study", note: "Nothing filled in" },
    {
      value: "existing",
      label: "An existing design",
      note: "Change it from there",
    },
  ],
};

export function CreateStudy() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [launch, setLaunch] = useState("vtol");
  const [design, setDesign] = useState<ExistingDesign>();
  const create = useMutation({
    mutationFn: (name: string) =>
      getStudyStore().save(createStudy(name, design?.choices ?? { [BODY_SHAPE.id]: "sections" })),
    onSuccess: (study) => {
      queryClient.setQueryData(studyKeys.detail(study.id), study);
      navigate(`/drones/${study.id}/${design ? "design" : "mission"}`);
    },
  });

  return (
    <>
      <div className="m-3">
        <StudyHeader />
      </div>
      <NameForm
        title="Name this drone study"
        submitLabel="Create study →"
        pending={create.isPending}
        wide={Boolean(design)}
        hideSubmit={Boolean(design)}
        onSubmit={(name) => create.mutate(name)}
      >
        <div className="-mx-[18px] mt-3">
          <Segmented
            field={START}
            value={design ? "existing" : "empty"}
            onChange={(start) =>
              setDesign(start === "existing" ? designsFor(launch)[0] : undefined)
            }
          />
        </div>
        {design ? (
          <DesignPicker
            launch={launch}
            onLaunch={(next) => {
              setLaunch(next);
              setDesign(designsFor(next)[0]);
            }}
            selected={design}
            onSelect={setDesign}
            action={
              <Button primary type="submit" disabled={create.isPending}>
                Create study →
              </Button>
            }
          />
        ) : null}
        {create.isError ? (
          <Notice>
            The study could not be saved. This browser may be blocking storage
            for this site.
          </Notice>
        ) : null}
      </NameForm>
    </>
  );
}
