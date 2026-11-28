/** The desk team. Notes are assigned to one of these three. Each keeps a record of finished jobs. */

export const WORKERS = [
  {
    id: "ada",
    name: "Ada",
    job: "Engineer",
    brief: "Writes code, tests, and fixes in the repository.",
  },
  {
    id: "wren",
    name: "Wren",
    job: "Researcher",
    brief: "Reads the repository and the web, then writes what she found.",
  },
  {
    id: "otto",
    name: "Otto",
    job: "Operator",
    brief: "Updates dependencies, cleans up, and keeps the checklist.",
  },
];

const IDS = new Set(WORKERS.map((item) => item.id));

export function workerById(id) {
  return WORKERS.find((item) => item.id === id) || null;
}

export function cleanWorker(id, { fallback = "" } = {}) {
  const key = String(id || "").toLowerCase();
  if (IDS.has(key)) return key;
  return fallback;
}
