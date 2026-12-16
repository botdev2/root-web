import { memo, useEffect, useMemo, useRef, useState } from "react";
import { markdownHtml } from "../markdown.js";
import { presentTurn } from "../agentRun.js";
import { useAppState } from "../AppState.jsx";
import { PlanCard, ReasonTrail, ToolGlyph, planSteps } from "./ReasonTrail.jsx";

const CONTEXT_CHARS = 8192 * 4;
const OVER_CHARS = Math.floor(CONTEXT_CHARS * 0.9);
const PAGE = 40;

const htmlCache = new Map();

function renderedHtml(text) {
  const key = String(text || "");
  const hit = htmlCache.get(key);
  if (hit) return hit;
  const html = markdownHtml(key);
  if (htmlCache.size > 240) htmlCache.delete(htmlCache.keys().next().value);
  htmlCache.set(key, html);
  return html;
}

function threadChars(messages) {
  let chars = 0;
  for (const message of messages) {
    chars += String(message?.text || "").length + String(message?.think || "").length;
  }
  return chars;
}

function ChatView({ sessionId, extras = [] }) {
  const messages = useMemo(() => extras.map(presentTurn).filter(Boolean), [extras]);
  const over = useMemo(() => threadChars(messages) >= OVER_CHARS, [messages]);
  const [shown, setShown] = useState(PAGE);
  const [forSession, setForSession] = useState(sessionId);
  if (forSession !== sessionId) {
    setForSession(sessionId);
    setShown(PAGE);
  }
  const visible = over ? messages.slice(Math.max(0, messages.length - shown)) : messages;
  const hidden = messages.length - visible.length;
  const scroller = useRef(null);
  const wasPending = useRef(false);
  const opened = useRef("");
  const skipScroll = useRef(false);
  const last = visible[visible.length - 1];
  const pending = !!last?.pending;

  useEffect(() => {
    const node = scroller.current;
    if (!node) return;
    if (skipScroll.current) {
      skipScroll.current = false;
      wasPending.current = pending;
      return;
    }
    const finished = wasPending.current && !pending && visible.length > 0;
    wasPending.current = pending;
    const openedNow = !!(sessionId && sessionId !== opened.current && visible.length && !pending);
    if (!finished && !openedNow) return;
    if (openedNow) opened.current = sessionId || "";
    if (over || !finished) {
      node.scrollTop = node.scrollHeight;
      return;
    }
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        node.scrollTo({ top: node.scrollHeight, behavior: "smooth" });
      });
    });
  }, [sessionId, visible.length, pending, over]);

  const showEarlier = () => {
    const node = scroller.current;
    const before = node ? node.scrollHeight : 0;
    const top = node ? node.scrollTop : 0;
    skipScroll.current = true;
    setShown((count) => count + PAGE);
    requestAnimationFrame(() => {
      if (!node) return;
      node.scrollTop = top + (node.scrollHeight - before);
    });
  };

  return (
    <div data-tour="thread" className="relative min-h-0 flex-1">
      <div ref={scroller} className="scroll-thin h-full overflow-y-auto px-4 py-5 md:px-8 md:py-6">
        <div className="mx-auto flex max-w-[820px] flex-col gap-3">
          {hidden > 0 && (
            <button
              type="button"
              onClick={showEarlier}
              className="mx-auto rounded-lg border border-[var(--stroke)] px-3 py-1.5 text-[12px] text-[var(--muted)] hover:bg-[var(--hover)]"
            >
              Show earlier
            </button>
          )}
          {visible.map((message, index) => (
            <Bubble key={message.id || `${sessionId}-${messages.length - visible.length + index}`} message={message} settle={over} />
          ))}
        </div>
      </div>
    </div>
  );
}

export default memo(ChatView);

const Bubble = memo(function Bubble({ message, settle }) {
  const { notice } = useAppState();
  const isUser = message.role === "user";
  const html = useMemo(
    () => (!message.pending && message.text ? renderedHtml(message.text) : ""),
    [message.pending, message.text],
  );
  const plan = useMemo(
    () => (!message.pending && message.mode === "plan" ? planSteps(message.text) : []),
    [message.pending, message.mode, message.text],
  );
  return (
    <article
      className={`${settle ? "" : "fade-up"} max-w-[88%] rounded-[14px] border px-4 py-3 text-[14px] leading-6 ${
        isUser
          ? "ml-auto border-[var(--stroke-soft)] bg-[color-mix(in_srgb,var(--bubble)_70%,transparent)]"
          : "border-[var(--stroke-soft)] bg-[color-mix(in_srgb,var(--panel)_74%,transparent)]"
      }`}
    >
      <div className="mb-1 flex items-center justify-between gap-3 text-[10.5px] uppercase tracking-wide text-[var(--faint)]">
        <span>{isUser ? "You" : "Agent"}</span>
        <button
          type="button"
          onClick={() => {
            navigator.clipboard?.writeText(message.text || "");
            notice("Copied.");
          }}
          className="normal-case tracking-normal hover:text-[var(--ink)]"
        >
          Copy
        </button>
      </div>
      <div>
        {message.trace?.length > 0 && (
          <ReasonTrail steps={message.trace} startedAt={message.startedAt} elapsedMs={message.elapsedMs} pending={!!message.pending} />
        )}
        {!message.trace?.length && message.think && (
          <details className="mb-2 text-[12px] text-[var(--muted)]">
            <summary className="cursor-pointer">Thinking</summary>
            <div className="mt-1 whitespace-pre-wrap">{message.think}</div>
          </details>
        )}
        {!message.pending && html && <div className="chat-md" dangerouslySetInnerHTML={{ __html: html }} />}
        {!message.pending && message.actions?.length > 0 && (
          <ul className="mt-3 space-y-1.5">
            {message.actions.map((action, index) => (
              <li key={`${action.kind}-${action.target}-${index}`} className="tool-row" style={{ animationDelay: `${index * 80}ms` }}>
                <span className={`tool-glyph tool-glyph-${action.kind || "spark"}`} style={{ animationDelay: `${index * 80}ms` }}>
                  <ToolGlyph kind={action.kind} />
                </span>
                <span className="min-w-0 text-[13px] leading-5 text-[var(--muted)]">
                  {action.verb}
                  {action.target ? <span className="tool-target">{action.target}</span> : null}
                </span>
              </li>
            ))}
          </ul>
        )}
        {plan.length > 0 && <PlanCard steps={plan} />}
      </div>
      {message.files?.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {message.files.map((name) => (
            <span key={name} className="rounded-md border border-[var(--stroke)] px-2 py-0.5 text-[11px] text-[var(--muted)]">
              {name}
            </span>
          ))}
        </div>
      )}
    </article>
  );
});
