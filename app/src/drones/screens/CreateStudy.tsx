import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";

import { createStudy } from "../model/study";
import { studyKeys } from "../state/studyKeys";
import { getStudyStore } from "../storage/studyStore";
import { Notice } from "../ui/controls";
import { StudyHeader } from "../ui/StudyHeader";
import { NameForm } from "./NameForm";

export function CreateStudy() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const create = useMutation({
    mutationFn: (name: string) => getStudyStore().save(createStudy(name)),
    onSuccess: (study) => {
      queryClient.setQueryData(studyKeys.detail(study.id), study);
      navigate(`/drones/${study.id}/mission`);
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
        onSubmit={(name) => create.mutate(name)}
      >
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
