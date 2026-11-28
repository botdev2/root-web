/** Three roles on the desk. Notes are assigned to one. Each keeps a record of finished jobs. */

export const WORKERS = [
  {
    id: "ada",
    job: "Engineer",
    brief: "Writes code, tests, and fixes in the repository.",
  },
  {
    id: "wren",
    job: "Researcher",
    brief: "Reads the repository and the web, then writes what was found.",
  },
  {
    id: "otto",
    job: "Operator",
    brief: "Updates dependencies, cleans up, and keeps the checklist.",
  },
];

const IDS = new Set(WORKERS.map((item) => item.id));

export function workerById(id) {
  return WORKERS.find((item) => item.id === id) || null;
}

export function workerLabel(id) {
  return workerById(id)?.job || "Engineer";
}

export function cleanWorker(id, { fallback = "" } = {}) {
  const key = String(id || "").toLowerCase();
  if (IDS.has(key)) return key;
  return fallback;
}
