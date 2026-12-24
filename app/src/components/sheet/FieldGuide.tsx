import { useEffect, useId, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";

import { QUIET_BUTTON } from "./quietButton";

/** Nonmodal reading panel: the design remains visible while choosing an input. */
export function FieldGuide({ title, children, onClose }: {
  title: string;
  children: ReactNode;
  onClose: () => void;
}) {
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const previous = document.activeElement;
    closeRef.current?.focus();
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        onClose();
      }
    };
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("keydown", escape);
      if (previous instanceof HTMLElement) previous.focus();
    };
  }, [onClose]);

  return createPortal(
    <section
      aria-labelledby={titleId}
      aria-modal="false"
      className="fixed bottom-4 left-4 right-4 z-50 flex max-h-[calc(100vh-32px)] flex-col rounded-lg bg-studio-panel font-sans text-copy text-ink-body shadow-[0_12px_40px_rgba(20,23,26,0.18)] sm:left-auto sm:top-4 sm:w-[min(560px,calc(100vw-32px))]"
      role="dialog"
    >
      <div className="flex items-center justify-between gap-4 border-b border-studio-fill px-5 py-4">
        <h2 className="m-0 text-lead font-semibold text-ink" id={titleId}>{title}</h2>
        <button
          className={QUIET_BUTTON}
          onClick={onClose}
          ref={closeRef}
          type="button"
        >
          Close guide
        </button>
      </div>
      <div className="min-h-0 overflow-y-auto p-5 leading-relaxed [&_a]:underline [&_a]:underline-offset-4 [&_h3]:mb-2 [&_h3]:mt-6 [&_h3]:font-semibold [&_h3]:text-ink [&_li]:mb-2 [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:mb-3 [&_ul]:pl-5">{children}</div>
    </section>, document.body
  );
}
