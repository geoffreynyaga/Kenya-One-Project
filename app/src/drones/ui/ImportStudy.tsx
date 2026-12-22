import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRef } from "react";
import { useNavigate } from "react-router-dom";

import { mergeStudy, readStudyFile } from "../model/revisions";
import { studyKeys } from "../state/studyKeys";
import { getStudyStore } from "../storage/studyStore";
import { Button, Notice } from "./controls";

/** Reads an exported study and opens it. */
export function ImportStudy() {
  const input = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const read = useMutation({
    mutationFn: async (file: File) => {
      const incoming = await readStudyFile(await file.text());
      const store = getStudyStore();
      const local = await store.get(incoming.id);
      const merged = mergeStudy(local, incoming);
      return merged === local ? local : store.save(merged);
    },
    onSuccess: (study) => {
      queryClient.removeQueries({ queryKey: studyKeys.detail(study.id) });
      navigate(`/drones/${study.id}/revisions`);
    },
  });

  return (
    <>
      <Button disabled={read.isPending} onClick={() => input.current?.click()}>
        Import
      </Button>
      <input
        ref={input}
        type="file"
        accept="application/json,.json"
        aria-label="Study file"
        className="sr-only"
        tabIndex={-1}
        onChange={(event) => {
          const [file] = event.target.files ?? [];
          if (file) read.mutate(file);
          event.target.value = "";
        }}
      />
      {read.isError ? (
        <div className="basis-full">
          <Notice>{read.error.message}</Notice>
        </div>
      ) : null}
    </>
  );
}
