import { useMemo, useState } from "react";
import { HELP } from "../../mock.js";
import { Page, Card } from "../ui.jsx";
import { findEpisode } from "../../tour/episodes.js";
import { findClassroom } from "../../classroom/episodes.js";
import { gradeOf, readProgress } from "../../classroom/progress.js";

export default function HelpView({ onOpen, onTour, onEpisode, onShip }) {
  const [id, setId] = useState("welcome");
  const [query, setQuery] = useState("");
  const page = HELP.find((item) => item.id === id) || HELP[0];
  const info = page.episode ? findClassroom(page.episode) || findEpisode(page.episode) : null;
  const progress = useMemo(() => readProgress(), [id]);
  const done = page.episode ? progress[page.episode] : null;
  const hits = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return HELP;
    return HELP.filter((item) => (item.title + item.summary + item.body + item.section).toLowerCase().includes(q));
  }, [query]);
  const sections = [...new Set(hits.map((item) => item.section))];

  return (
    <Page wide>
      <div className="grid gap-4 md:grid-cols-[240px_1fr]">
        <Card className="h-fit p-2">
          {onShip && (
            <button
              type="button"
              onClick={onShip}
              className="mb-2 flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[var(--accent)] text-[13px] text-[var(--bg)]"
            >
              Ship an app
            </button>
          )}
          {onTour && (
            <button
              type="button"
              onClick={onTour}
              className="mb-2 flex h-11 w-full items-center justify-center gap-2 rounded-lg border border-[var(--stroke)] text-[13px]"
            >
              Take the tour
            </button>
          )}
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search help"
            className="mb-2 h-10 w-full rounded-lg border border-[var(--stroke)] bg-[var(--input)] px-3 text-[13px] outline-none"
          />
          {sections.map((section) => (
            <div key={section} className="mb-2">
              <div className="px-2 py-1 text-[11px] text-[var(--faint)]">{section}</div>
              {hits
                .filter((item) => item.section === section)
                .map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setId(item.id)}
                    className={`flex h-10 w-full items-center rounded-lg px-2 text-left text-[13px] ${
                      id === item.id ? "bg-[var(--sidebar-sel)]" : "hover:bg-[var(--hover)]"
                    }`}
                  >
                    <span className="min-w-0 flex-1 truncate">{item.title}</span>
                    {item.episode && progress[item.episode] && <span className="ml-1 text-[11px] text-[var(--accent)]">done</span>}
                  </button>
                ))}
            </div>
          ))}
          {hits.length === 0 && <div className="px-2 py-3 text-[12px] text-[var(--faint)]">No matches</div>}
        </Card>
        <Card className="p-5">
          <div className="text-[11px] text-[var(--faint)]">{page.section}</div>
          <h2 className="mt-1 text-[22px]">{page.title}</h2>
          <p className="mt-2 text-[13px] text-[var(--muted)]">{page.summary}</p>
          <p className="mt-4 text-[14px] leading-6">{page.body}</p>
          <ul className="mt-4 list-disc space-y-1 pl-5 text-[13px] text-[var(--muted)]">
            {page.bullets.map((bullet) => (
              <li key={bullet}>{bullet}</li>
            ))}
          </ul>
          {page.episode && onEpisode && (
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onEpisode(page.episode)}
                className="h-11 rounded-lg bg-[var(--accent)] px-5 text-[13px] text-[var(--bg)]"
              >
                {info?.number
                  ? `${done ? "Replay" : "Start"} Episode ${info.number}`
                  : `${done ? "Replay" : "Watch"} ${info?.title || "the demo"}`}
              </button>
              <span className="text-[12px] text-[var(--faint)]">
                About {info?.minutes} minutes. Leave any time with Esc.
                {done && !info?.meta?.hideStars ? ` Last result: grade ${gradeOf(done.stars, done.total)}, ${done.stars}/${done.total} stars.` : ""}
              </span>
            </div>
          )}
          {page.id === "paper" && (
            <div className="mt-5 flex flex-wrap gap-3">
              <a href="/paper" className="inline-flex h-11 items-center rounded-lg bg-[var(--accent)] px-5 text-[13px] text-[var(--bg)]">
                Open /paper
              </a>
              <a href="/thesis" className="inline-flex h-11 items-center rounded-lg border border-[var(--line)] px-5 text-[13px] text-[var(--text)]">
                Open /thesis
              </a>
            </div>
          )}
          {page.id === "keyboard" && (
            <p className="mt-5 text-[13px] text-[var(--muted)]">Press Ctrl+/ (⌘/) anytime for the live hotkey sheet.</p>
          )}
          {page.id === "control" && (
            <button type="button" onClick={() => onOpen?.("settings")} className="mt-5 text-[13px] text-[var(--accent)]">
              Open Settings →
            </button>
          )}
          {page.id === "account" && (
            <button type="button" onClick={() => onOpen?.("account")} className="mt-5 text-[13px] text-[var(--accent)]">
              Open Account →
            </button>
          )}
          {page.id === "automations" && (
            <button type="button" onClick={() => onOpen?.("automations")} className="mt-5 text-[13px] text-[var(--accent)]">
              Open Automations →
            </button>
          )}
          {page.id === "marketplace" && (
            <button type="button" onClick={() => onOpen?.("marketplace")} className="mt-5 text-[13px] text-[var(--accent)]">
              Open Marketplace →
            </button>
          )}
          {page.id === "trades" && (
            <button type="button" onClick={() => onOpen?.("markets")} className="mt-5 text-[13px] text-[var(--accent)]">
              Open Markets →
            </button>
          )}
          {page.id === "notes" && (
            <button type="button" onClick={() => onOpen?.("home")} className="mt-5 text-[13px] text-[var(--accent)]">
              Open home clock →
            </button>
          )}
        </Card>
      </div>
    </Page>
  );
}
