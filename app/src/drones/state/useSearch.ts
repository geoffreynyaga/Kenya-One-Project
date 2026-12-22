import { useEffect, useRef, useState } from "react";

import { searchKey, type SearchSpec, type SearchState } from "../model/search";
import type { SearchReport, SearchRequest } from "./searchLoop";

export type SearchStatus = "idle" | "running" | "paused" | "done" | "failed";

export interface SearchRun {
  spec: SearchSpec;
  key: string;
  state: SearchState | null;
}

/** One search at a time, in its own thread. Leaving the page ends it. */
export function useSearch() {
  const worker = useRef<Worker | null>(null);
  const [status, setStatus] = useState<SearchStatus>("idle");
  const [run, setRun] = useState<SearchRun | null>(null);

  const stop = () => {
    worker.current?.terminate();
    worker.current = null;
  };
  useEffect(() => stop, []);
  const send = (request: SearchRequest) =>
    worker.current?.postMessage(request);

  return {
    status,
    run,
    start(spec: SearchSpec) {
      stop();
      const next = new Worker(
        new URL("./search.worker.ts", import.meta.url),
        { type: "module" }
      );
      worker.current = next;
      next.onmessage = ({ data }: MessageEvent<SearchReport>) => {
        // A slice already under way when the search was stopped.
        if (worker.current !== next) return;
        if (data.state)
          setRun((current) => current && { ...current, state: data.state });
        if (data.done) {
          setStatus("done");
          stop();
        }
      };
      next.onerror = () => {
        setStatus("failed");
        stop();
      };
      setRun({ spec, key: searchKey(spec.draft), state: null });
      setStatus("running");
      send({ type: "start", spec });
    },
    pause() {
      if (status !== "running") return;
      send({ type: "pause" });
      setStatus("paused");
    },
    resume() {
      send({ type: "resume" });
      setStatus("running");
    },
    cancel() {
      stop();
      setRun(null);
      setStatus("idle");
    },
  };
}
