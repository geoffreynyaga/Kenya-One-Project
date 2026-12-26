/** The design each project was left with, kept while another one is open. */
export type ProjectSnapshot = Record<string, string>;

const SNAPSHOT_PREFIX = "design:projectState:v1:";

/** `design:` keys that belong to the browser or already name their project. */
const NOT_SHARED = [
  "design:projects:v1",
  "design:activeProjectId",
  "design:layout:v1:",
  SNAPSHOT_PREFIX,
];

const isDesignKey = (key: string) =>
  key.startsWith("kenya-one:") ||
  (key.startsWith("design:") &&
    !NOT_SHARED.some((prefix) => key.startsWith(prefix)));

/** Reads every stored value that describes the open project's design. */
export function readDesignState(): ProjectSnapshot {
  const snapshot: ProjectSnapshot = {};
  for (let index = 0; index < window.localStorage.length; index += 1) {
    const key = window.localStorage.key(index);
    if (key === null || !isDesignKey(key)) continue;
    const value = window.localStorage.getItem(key);
    if (value !== null) snapshot[key] = value;
  }
  return snapshot;
}

/** Replaces the stored design, so nothing of the previous one stays behind. */
export function writeDesignState(next: ProjectSnapshot): void {
  Object.keys(readDesignState()).forEach((key) =>
    window.localStorage.removeItem(key)
  );
  Object.entries(next).forEach(([key, value]) =>
    window.localStorage.setItem(key, value)
  );
}

export function saveSnapshot(projectId: string, state: ProjectSnapshot): void {
  window.localStorage.setItem(
    SNAPSHOT_PREFIX + projectId,
    JSON.stringify(state)
  );
}

export function loadSnapshot(projectId: string): ProjectSnapshot | null {
  const raw = window.localStorage.getItem(SNAPSHOT_PREFIX + projectId);
  if (raw === null) return null;
  try {
    return JSON.parse(raw) as ProjectSnapshot;
  } catch {
    return null;
  }
}
