import { FormEvent, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSetAtom } from "jotai";
import { useNavigate } from "react-router-dom";

import { PAGE_BUTTON, PAGE_FOCUS } from "../components/pageButton";
import { aircraftTypeKeys } from "../api/aircraftTypes";
import { getCalculationClient } from "../api/client";
import { createProjectAtom } from "../domain/atoms";
import AircraftSketch from "./AircraftSketch";
import { createProjectSchema } from "./createProjectSchema";

const TITLE =
  "m-0 text-[clamp(34px,4vw,44px)] font-semibold leading-[1.05] tracking-[-0.03em]";

interface NameStepProps {
  name: string;
  error: string | null;
  onNameChange: (name: string) => void;
  onContinue: (event: FormEvent<HTMLFormElement>) => void;
}

function NameStep({ name, error, onNameChange, onContinue }: NameStepProps) {
  const validName = createProjectSchema.shape.name.safeParse(name).success;

  return (
    <form noValidate onSubmit={onContinue} className="max-w-[560px]">
      <h1 className={TITLE}>
        <label htmlFor="project-name">Name this aircraft</label>
      </h1>
      <input
        id="project-name"
        autoComplete="off"
        maxLength={80}
        value={name}
        onChange={(event) => onNameChange(event.target.value)}
        placeholder="For example, Kestrel"
        aria-describedby={error ? "project-name-error" : undefined}
        aria-invalid={Boolean(error)}
        className={`mt-8 min-h-[52px] w-full rounded-lg bg-studio-panel px-4 text-[19px] text-ink placeholder:text-ink-muted ${PAGE_FOCUS}`}
      />
      {error ? (
        <p
          id="project-name-error"
          className="m-0 mt-2 text-accent-dark"
          role="alert"
        >
          {error}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={!validName}
        className={`mt-6 ${PAGE_BUTTON.ink}`}
      >
        Choose a category
      </button>
    </form>
  );
}

export default function CreateProject() {
  const navigate = useNavigate();
  const saveProject = useSetAtom(createProjectAtom);
  const [step, setStep] = useState<1 | 2>(1);
  const [name, setName] = useState("");
  const [selectedType, setSelectedType] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);
  const [categoryError, setCategoryError] = useState<string | null>(null);

  const aircraftTypes = useQuery({
    queryKey: aircraftTypeKeys.catalog,
    queryFn: () => getCalculationClient().aircraftTypes(),
    staleTime: 24 * 60 * 60 * 1000,
  });

  const continueToCategories = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const result = createProjectSchema.shape.name.safeParse(name);
    if (!result.success) {
      setNameError(result.error.issues[0]?.message ?? "Enter a project name.");
      return;
    }
    setName(result.data);
    setNameError(null);
    setStep(2);
  };

  const createProject = () => {
    const result = createProjectSchema.safeParse({
      name,
      aircraftType: selectedType ?? "",
    });
    const categoryExists = aircraftTypes.data?.some(
      ({ value }) => value === selectedType
    );

    if (!result.success || !categoryExists) {
      setCategoryError("Select an aircraft category.");
      return;
    }

    const project = saveProject(result.data);
    navigate(`/projects/${project.id}/mtow`);
  };

  return (
    <main className="mx-auto w-full max-w-[1144px] flex-1 px-4 pb-10 pt-12 text-[16px] leading-[1.5] text-ink sm:px-8">
      {step === 1 ? (
        <NameStep
          name={name}
          error={nameError}
          onNameChange={(nextName) => {
            setName(nextName);
            if (nameError) setNameError(null);
          }}
          onContinue={continueToCategories}
        />
      ) : (
        <>
          <h1 className={TITLE}>What kind of aircraft is {name}?</h1>
          <p className="m-0 max-w-[620px] pb-8 pt-3 text-ink-body">
            This sets the sizing method and the empty-weight model. Unmanned
            categories are sized by fixed weights and mass fractions; every
            other category by the fuel-fraction methods.
          </p>

          {aircraftTypes.isPending ? (
            <p role="status" className="m-0 text-ink-muted">
              Loading aircraft categories…
            </p>
          ) : null}
          {aircraftTypes.isError ? (
            <div role="alert" className="max-w-xl rounded-lg bg-accent-wash p-5">
              <p className="m-0 pb-4 text-accent-dark">
                The aircraft categories could not be loaded, so no project has
                been created. Try again.
              </p>
              <button
                type="button"
                className={PAGE_BUTTON.quiet}
                onClick={() => aircraftTypes.refetch()}
              >
                Try again
              </button>
            </div>
          ) : null}
          {aircraftTypes.isSuccess ? (
            <div
              role="radiogroup"
              aria-label="Aircraft category"
              className="grid grid-cols-[repeat(auto-fill,minmax(min(230px,100%),1fr))] gap-3"
            >
              {aircraftTypes.data.map((aircraft) => {
                const selected = aircraft.value === selectedType;
                return (
                  <button
                    key={aircraft.value}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => {
                      setSelectedType(aircraft.value);
                      setCategoryError(null);
                    }}
                    className={`grid gap-2 rounded-lg bg-studio-panel p-4 text-left ${PAGE_FOCUS} ${
                      selected
                        ? "shadow-[inset_0_0_0_2px_#14171a]"
                        : "hover:bg-white"
                    }`}
                  >
                    <AircraftSketch type={aircraft.value} />
                    <span className="grid leading-[1.3]">
                      <span className="font-semibold">{aircraft.label}</span>
                      <span className="text-[14px] text-ink-muted">
                        {aircraft.group.replace(" · ", ", ")}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          ) : null}

          <footer className="sticky bottom-0 mt-6 flex flex-wrap items-center gap-3 bg-studio-canvas py-4">
            <button
              type="button"
              onClick={() => setStep(1)}
              className={PAGE_BUTTON.quiet}
            >
              Change the name
            </button>
            <button
              type="button"
              disabled={!selectedType || !aircraftTypes.data}
              onClick={createProject}
              className={PAGE_BUTTON.ink}
            >
              Create aircraft
            </button>
            {categoryError ? (
              <span role="alert" className="text-accent-dark">
                {categoryError}
              </span>
            ) : null}
          </footer>
        </>
      )}
    </main>
  );
}
