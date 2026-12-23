import { Hint } from "../../components/sheet/Hint";
import { isLocked, writeChoices } from "../model/fields";
import { MATERIAL_ID } from "../model/layoutFields";
import { MATERIALS } from "../model/materials";
import { useStudy } from "../state/StudyProvider";
import { SELECT } from "./controls";

/** What the airframe is made of, which sets how it looks in 3D. */
export function MaterialPicker() {
  const { study, update } = useStudy();
  const { draft } = study;
  const material = draft.choices[MATERIAL_ID] ?? "";
  const names =
    !material || MATERIALS.includes(material)
      ? MATERIALS
      : [material, ...MATERIALS];
  return (
    <div className="flex flex-col gap-1.5 px-[18px] py-2">
      <span className="flex items-center gap-2">
        <label htmlFor={MATERIAL_ID}>Airframe material</label>
        <Hint
          inputId={MATERIAL_ID}
          spec={{
            label: "Airframe material",
            body: "The material you can see on the outside. It sets how the aircraft looks in 3D and changes no result. To allow for a lighter or heavier airframe, change the structure share on the Sizing step.",
          }}
        />
      </span>
      <select
        id={MATERIAL_ID}
        className={`w-full ${SELECT}`}
        disabled={isLocked(draft, MATERIAL_ID)}
        value={material}
        onChange={(event) => {
          const { value } = event.target;
          update((current) => ({
            ...current,
            draft: writeChoices(current.draft, { [MATERIAL_ID]: value }),
          }));
        }}
      >
        {material ? null : <option value="">Not chosen</option>}
        {names.map((name) => (
          <option key={name} value={name}>
            {name[0].toUpperCase() + name.slice(1)}
          </option>
        ))}
      </select>
    </div>
  );
}
