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
  const consumers = files
    .filter(
      ({ path }) =>
        !path.startsWith("drones/") && !/\.test\.tsx?$/.test(path)
    )
    .filter((file) => file.imports.some((to) => to.startsWith("drones/")))
    .map(({ path }) => path);
  expect(consumers).toEqual(["screens/landingPage.tsx"]);
});
