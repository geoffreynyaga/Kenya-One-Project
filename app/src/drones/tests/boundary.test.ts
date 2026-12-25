import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";

const SRC = resolve(__dirname, "../..");

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) return walk(path);
    return /\.tsx?$/.test(entry) ? [path] : [];
  });
}

function imports(path: string): string[] {
  const source = readFileSync(path, "utf8");
  return [...source.matchAll(/(?:from|import\()\s*"(\.[^"]+)"/g)].map(
    ([, target]) =>
      relative(SRC, resolve(dirname(path), target)).replaceAll("\\", "/")
  );
}

const files = walk(SRC).map((path) => ({
  path: relative(SRC, path).replaceAll("\\", "/"),
  imports: imports(path),
}));

test("the drone workspace never reads general aviation state or pages", () => {
  const offenders = files
    .filter(({ path }) => path.startsWith("drones/"))
    .filter((file) =>
      file.imports.some((target) =>
        /^(containers|navigation|screens|domain\/(atoms|projects|stages|loops))/.test(
          target
        )
      )
    )
    .map(({ path }) => path);
  expect(offenders).toEqual([]);
});

test("only the shared router opens the drone workspace", () => {
  // The gallery may export the two published examples, but cannot open a
  // workspace or read a user's saved studies.
  const galleryImports: Record<string, string[]> = {
    "screens/gallery/Gallery.tsx": ["drones/ui/download"],
    "screens/gallery/galleryData.ts": [
      "drones/model/designs/tail-sitter-inspection.json",
      "drones/model/designs/vtol-survey.json",
      "drones/model/revisions",
      "drones/model/study",
    ],
  };
  const consumers = files
    .filter(
      ({ path }) => !path.startsWith("drones/") && !/\.test\.tsx?$/.test(path)
    )
    .filter(({ imports, path }) =>
      imports.some(
        (to) => to.startsWith("drones/") && !galleryImports[path]?.includes(to)
      )
    )
    .map(({ path }) => path);
  expect(consumers).toEqual(["screens/landingPage.tsx"]);
});
