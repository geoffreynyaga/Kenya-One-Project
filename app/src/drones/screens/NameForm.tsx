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
  onSubmit,
  children,
}: {
  title: string;
  initial?: string;
  submitLabel: string;
  pending?: boolean;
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
    <main className="flex flex-1 items-center justify-center bg-panel bg-draft bg-grid-32 px-5 py-10">
      <form noValidate onSubmit={submit} className="w-full max-w-[520px]">
        <h1 className="m-0 mb-7 text-[30px] font-normal leading-[1.15]">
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
          className="w-full border-b border-dashed border-series-compare bg-transparent px-0.5 pb-2 text-[22px] leading-[1.3] text-ink outline-none focus:border-accent"
        />
        {error ? (
          <p
            id="study-name-error"
            role="alert"
            className="m-0 mt-2 font-mono text-meta text-accent-dark"
          >
            {error}
          </p>
        ) : null}
        <div className="mb-5 mt-[26px]">
          <Button primary type="submit" disabled={pending}>
            {submitLabel}
          </Button>
        </div>
        {children}
      </form>
    </main>
  );
}
