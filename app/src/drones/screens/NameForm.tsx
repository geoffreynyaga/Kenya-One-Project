import { useState } from "react";
import type { FormEvent, ReactNode } from "react";

import { studyNameSchema } from "../model/study";
import { Button } from "../ui/controls";

/** The naming sheet, shared by creating a study and renaming one. */
export function NameForm({
  title,
  initial = "",
  submitLabel,
  pending = false,
  wide = false,
  hideSubmit = false,
  onSubmit,
  children,
}: {
  title: string;
  initial?: string;
  submitLabel: string;
  pending?: boolean;
  /** Room for a list beside the name. */
  wide?: boolean;
  /** Leaves the submit button to the children, which then hold one. */
  hideSubmit?: boolean;
  onSubmit: (name: string) => void;
  children?: ReactNode;
}) {
  const [name, setName] = useState(initial);
  const [error, setError] = useState<string | null>(null);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const parsed = studyNameSchema.safeParse(name);
    if (parsed.success) onSubmit(parsed.data);
    else setError(parsed.error.issues[0].message);
  };

  return (
    <main className="flex flex-1 items-center justify-center px-5 py-10">
      <form noValidate onSubmit={submit} className={`studio-panel w-full p-6 ${wide ? "max-w-[1080px]" : "max-w-[440px]"}`}>
        <h1 className="m-0 mb-4 text-lead font-semibold text-ink">
          <label htmlFor="study-name">{title}</label>
        </h1>
        <input
          id="study-name"
          autoComplete="off"
          maxLength={80}
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            setError(null);
          }}
          aria-describedby={error ? "study-name-error" : undefined}
          aria-invalid={Boolean(error)}
          className="w-full border-b border-dashed border-ink bg-transparent pb-2 text-lead text-ink outline-none"
        />
        {error ? (
          <p
            id="study-name-error"
            role="alert"
            className="m-0 mt-2 text-small text-accent-dark"
          >
            {error}
          </p>
        ) : null}
        {children}
        {hideSubmit ? null : (
          <div className="mt-5">
            <Button primary type="submit" disabled={pending}>
              {submitLabel}
            </Button>
          </div>
        )}
      </form>
    </main>
  );
}
