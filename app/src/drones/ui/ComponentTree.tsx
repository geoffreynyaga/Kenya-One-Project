import { componentsOf, type Component } from "../model/components";
import { useStudy } from "../state/StudyProvider";

function Branch({
  parent,
  components,
}: {
  parent: string | null;
  components: Component[];
}) {
  const children = components.filter((part) => part.parent === parent);
  if (children.length === 0) return null;
  return (
    <ul className="m-0 flex list-none flex-col gap-1.5 p-0 [&_ul]:pl-4">
      {children.map((part) => (
        <li key={part.id} className="text-copy text-ink-body [&>ul]:mt-2">
          {part.label}
          <Branch parent={part.id} components={components} />
        </li>
      ))}
    </ul>
  );
}

export function ComponentTree() {
  const { study } = useStudy();
  const components = componentsOf(study.draft);
  return (
    <>
      {components.length ? (
        <Branch parent={null} components={components} />
      ) : (
        <p className="m-0 text-copy leading-[1.5] text-ink-muted">
          Choose a layout to list its parts.
        </p>
      )}
    </>
  );
}
