import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";

import { mergeStudy, readStudyFile } from "../model/revisions";
import { studyKeys } from "../state/studyKeys";
import { getStudyStore } from "../storage/studyStore";
import { Button, Notice } from "./controls";

/** Reads an exported study, chosen or dropped anywhere on the page, and opens it. */
export function ImportStudy({
  buttonClassName,
}: {
  /** Replaces the workspace button style on pages outside it. */
  buttonClassName?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const read = useMutation({
    mutationFn: async ([file, ...others]: File[]) => {
      if (others.length) throw new Error("Import one study file at a time.");
      const incoming = await readStudyFile(await file.text());
      const store = getStudyStore();
      const local = await store.get(incoming.id);
      const merged = mergeStudy(local, incoming);
      return merged === local ? local : store.save(merged);
    },
    onSuccess: (study) => {
      queryClient.removeQueries({ queryKey: studyKeys.detail(study.id) });
      navigate(`/drones/${study.id}/design`);
    },
  });
  const { mutate, isPending } = read;

  useEffect(() => {
    const over = (event: DragEvent) => {
      if (!event.dataTransfer?.types.includes("Files")) return;
      event.preventDefault();
      setDragging(true);
    };
    const leave = (event: DragEvent) => {
      // Moving between elements also fires this, with the next one named.
      if (!event.relatedTarget) setDragging(false);
    };
    const drop = (event: DragEvent) => {
      if (!event.dataTransfer?.types.includes("Files")) return;
      event.preventDefault();
      setDragging(false);
      const files = [...event.dataTransfer.files];
      if (files.length && !isPending) mutate(files);
    };
    window.addEventListener("dragover", over);
    window.addEventListener("dragleave", leave);
    window.addEventListener("drop", drop);
    return () => {
      window.removeEventListener("dragover", over);
      window.removeEventListener("dragleave", leave);
      window.removeEventListener("drop", drop);
    };
  }, [mutate, isPending]);

  return (
    <>
      {buttonClassName ? (
        <button
          type="button"
          className={buttonClassName}
          disabled={isPending}
          onClick={() => input.current?.click()}
        >
          Import
        </button>
      ) : (
        <Button disabled={isPending} onClick={() => input.current?.click()}>
          Import
        </Button>
      )}
      <input
        ref={input}
        type="file"
        accept="application/json,.json"
        aria-label="Study file"
        className="sr-only"
        tabIndex={-1}
        onChange={(event) => {
          const [file] = event.target.files ?? [];
          if (file) mutate([file]);
          event.target.value = "";
        }}
      />
      {dragging ? (
        <div className="pointer-events-none fixed inset-3 z-50 flex items-center justify-center rounded-md border-2 border-dashed border-ink bg-white/90 text-lead font-semibold text-ink">
          Drop the study file to import it
        </div>
      ) : null}
      {read.isError ? (
        <div className="basis-full">
          <Notice>{read.error.message}</Notice>
        </div>
      ) : null}
    </>
  );
}
