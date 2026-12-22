import { useStudy } from "../state/StudyProvider";
import { NameForm } from "./NameForm";

export function RenameStudy() {
  const { study, update } = useStudy();
  return (
    <NameForm
      title="Rename this study"
      initial={study.name}
      submitLabel="Save name"
      onSubmit={(name) =>
        update((current) =>
          current.name === name ? current : { ...current, name }
        )
      }
    />
  );
}
