/** Day-note helpers shared by the clock, Notes view, and Miles. */

import { dayPartFromDate } from "./dayClock.js";
import { cleanWorker, workerById } from "./workers.js";

export function todayKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function normalizeNote(row, fallbackPart = dayPartFromDate()) {
  if (!row || typeof row !== "object") return null;
  const text = String(row.text || "").trim();
  if (!text) return null;
  return {
    id: String(row.id || Date.now()),
    text: text.slice(0, 280),
    done: Boolean(row.done),
    part: String(row.part || fallbackPart),
    day: String(row.day || todayKey()).slice(0, 10),
    projectId: String(row.projectId || ""),
    projectLabel: String(row.projectLabel || ""),
    conversationId: String(row.conversationId || ""),
    conversationTitle: String(row.conversationTitle || ""),
    milesRemind: Boolean(row.milesRemind),
    worker: cleanWorker(row.worker, { fallback: row.milesRemind ? "ada" : "" }),
    remindAt: row.remindAt ? String(row.remindAt) : null,
    plan: String(row.plan || "").slice(0, 2000),
    createdAt: row.createdAt || "",
    updatedAt: row.updatedAt || "",
  };
}

export function noteLinkLabel(note) {
  if (!note) return "";
  if (note.conversationTitle) return note.conversationTitle;
  if (note.projectLabel) return note.projectLabel;
  if (note.conversationId) return "Chat";
  if (note.projectId) return "Project";
  return "";
}

export function remindLabel(note) {
  if (!note?.milesRemind) return "";
  const person = workerById(note.worker) || workerById("ada");
  if (!note.remindAt) return person.name + " will do this";
  const at = Date.parse(note.remindAt);
  if (!Number.isFinite(at)) return person.name + " will do this";
  const date = new Date(at);
  return person.name + " · " + String(date.getHours()).padStart(2, "0") + ":" + String(date.getMinutes()).padStart(2, "0");
}

export function milesOpenNotes(notes) {
  return (Array.isArray(notes) ? notes : [])
    .filter((note) => note && !note.done && note.milesRemind && String(note.text || "").trim())
    .slice()
    .sort((left, right) => {
      const leftAt = left.remindAt ? Date.parse(left.remindAt) : Number.MAX_SAFE_INTEGER;
      const rightAt = right.remindAt ? Date.parse(right.remindAt) : Number.MAX_SAFE_INTEGER;
      if (leftAt !== rightAt) return leftAt - rightAt;
      return String(left.createdAt || "").localeCompare(String(right.createdAt || ""));
    });
}

export function milesWorkQueue(notes, now = Date.now()) {
  return dueLocalNotes(notes, now)
    .slice()
    .sort((left, right) => {
      const leftAt = left.remindAt ? Date.parse(left.remindAt) : Number.MAX_SAFE_INTEGER;
      const rightAt = right.remindAt ? Date.parse(right.remindAt) : Number.MAX_SAFE_INTEGER;
      if (leftAt !== rightAt) return leftAt - rightAt;
      return String(left.createdAt || "").localeCompare(String(right.createdAt || ""));
    });
}

export function dueLocalNotes(notes, now = Date.now()) {
  return (Array.isArray(notes) ? notes : []).filter((note) => {
    if (!note || note.done || !note.milesRemind) return false;
    if (!note.remindAt) return note.part === dayPartFromDate(new Date(now));
    const at = Date.parse(note.remindAt);
    return Number.isFinite(at) && at <= now;
  });
}
