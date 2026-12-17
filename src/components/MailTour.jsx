import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import portrait from "../assets/avatar.png";

export const MAIL_TOUR_SEEN = "root-mail-tour-seen-2";

export const WELCOME_WALLET = "0x" + "000dead".padEnd(36, "0") + "dead";
export const WELCOME_TO = WELCOME_WALLET + "@useroot.sh";
export const WELCOME_SUBJECT = "Hello";
export const WELCOME_TEXT = "Hello,\n\nI just opened my mailbox on Root.";

export const MAIL_TOUR = [
  {
    id: "hello",
    kicker: "Mail",
    title: "This is your mailbox",
    body: "We'll write to 0x000dead and wait for the reply.",
    next: "Start",
  },
  {
    id: "address",
    kicker: "Address",
    title: "The address is your wallet",
    body: "Mail to another wallet stays on Root. Any other address is sent out as email.",
    target: "address",
    next: "Next",
  },
  {
    id: "write",
    kicker: "New message",
    title: "Write to 0x000dead",
    body: "The letter is addressed. Send it.",
    target: "compose",
    phase: "compose",
    next: "Send",
  },
  {
    id: "sent",
    kicker: "Sent",
    title: "On its way",
    body: "Sent to 0x000dead.",
    wait: "Waiting for a reply",
    waitMs: 3200,
    target: "row",
    phase: "sent",
  },
  {
    id: "inbox",
    kicker: "Inbox",
    title: "0x000dead wrote back",
    body: "A letter just arrived.",
    target: "folder-inbox",
    phase: "inbox",
    next: "Open it",
  },
  {
    id: "read",
    kicker: "Reading",
    title: "Welcome to Root",
    body: "That's the letter. It stays in this mailbox.",
    target: "reader",
    phase: "read",
    next: "Next",
  },
  {
    id: "apps",
    kicker: "Mail apps",
    title: "Add it to a mail app",
    body: "Apple Mail takes a profile. Other apps use the copied IMAP and SMTP setup. The app asks you to trust this server's certificate once.",
    target: "apps",
    phase: "apps",
    next: "Next",
  },
  {
    id: "api",
    kicker: "Email API",
    title: "A key for the API",
    body: "Generate a key on the right. It can read and send for 31 days, and a mail app can use it as the password.",
    target: "api",
    phase: "api",
    next: "Done",
  },
];

export function welcomeSent(mailbox) {
  return {
    id: "welcome-sent",
    from: mailbox,
    to: [WELCOME_TO],
    subject: WELCOME_SUBJECT,
    text: WELCOME_TEXT,
    receivedUtc: new Date().toISOString(),
    unread: false,
  };
}

export function welcomeInbox(mailbox) {
  return {
    id: "welcome-in",
    from: WELCOME_TO,
    to: [mailbox],
    subject: "Welcome to Root",
    text: [
      "Welcome to Root.",
      "",
      "This mailbox belongs to your wallet. Letters between wallets stay here, encrypted, and open with the same signature you just used.",
      "",
      "You can write to any other wallet at @useroot.sh, or to a normal inbox. A mail app can add this account over IMAP and SMTP. When a program should send for you, make an email API key. It lasts 31 days.",
      "",
      "Glad you opened it.",
      "",
      "0x000dead",
    ].join("\n"),
    receivedUtc: new Date().toISOString(),
    unread: true,
  };
}

export function mailTourSeen() {
  try {
    return localStorage.getItem(MAIL_TOUR_SEEN) === "1";
  } catch {
    return false;
  }
}

export function markMailTourSeen() {
  try {
    localStorage.setItem(MAIL_TOUR_SEEN, "1");
  } catch {
    /* ignore */
  }
}

function placeCard(rect, vw, vh, height) {
  const margin = 16;
  const popW = Math.min(360, vw - margin * 2);
  const parked = { left: Math.max(margin, vw - popW - 20), top: Math.max(margin, vh - height - 20), width: popW };
  if (!rect || vw < 720) {
    if (!rect) return parked;
    const centre = rect.top + rect.height / 2;
    const top = centre > vh / 2 ? margin + 8 : Math.max(margin, vh - height - 16);
    return { left: margin, top, width: Math.min(vw - margin * 2, 420) };
  }
  const gap = 18;
  const clampTop = (top) => Math.min(Math.max(margin, top), vh - height - margin);
  const clampLeft = (left) => Math.min(Math.max(margin, left), vw - popW - margin);
  const centreX = rect.left + rect.width / 2;
  const centreY = rect.top + rect.height / 2;
  const options = [
    { left: rect.left + rect.width + gap, top: clampTop(centreY - height / 2) },
    { left: rect.left - gap - popW, top: clampTop(centreY - height / 2) },
    { left: clampLeft(centreX - popW / 2), top: rect.top + rect.height + gap },
    { left: clampLeft(centreX - popW / 2), top: rect.top - gap - height },
  ];
  for (const spot of options) {
    if (spot.left >= margin && spot.left + popW <= vw - margin && spot.top >= margin && spot.top + height <= vh - margin) {
      return { ...spot, width: popW };
    }
  }
  return parked;
}

export default function MailTour({ step, onBack, onNext, onSkip }) {
  const current = MAIL_TOUR[step] || MAIL_TOUR[0];
  const body = current.body || "";
  const [spot, setSpot] = useState(null);
  const [box, setBox] = useState({ w: window.innerWidth, h: window.innerHeight });
  const [cardHeight, setCardHeight] = useState(220);
  const [waiting, setWaiting] = useState(false);
  const [auto, setAuto] = useState(false);
  const [typed, setTyped] = useState(0);
  const [typedDone, setTypedDone] = useState(false);
  const [cursor, setCursor] = useState({ x: -40, y: -40, show: false, tap: 0 });
  const cardRef = useRef(null);
  const nextRef = useRef(onNext);
  nextRef.current = onNext;

  useEffect(() => {
    const fit = () => setBox({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);

  useEffect(() => {
    if (!current.waitMs) {
      setWaiting(false);
      return undefined;
    }
    setWaiting(true);
    const timer = window.setTimeout(() => nextRef.current(), current.waitMs);
    return () => window.clearTimeout(timer);
  }, [step, current.waitMs]);

  useEffect(() => {
    const text = MAIL_TOUR[step]?.body || "";
    setTyped(0);
    setTypedDone(text.length === 0);
    const stride = Math.max(1, Math.round(text.length / 80));
    let at = 0;
    const timer = window.setInterval(() => {
      at += stride;
      if (at >= text.length) {
        setTyped(text.length);
        setTypedDone(true);
        window.clearInterval(timer);
      } else {
        setTyped(at);
      }
    }, 32);
    return () => window.clearInterval(timer);
  }, [step]);

  useEffect(() => {
    if (!auto || waiting || !typedDone) return undefined;
    const delay = Math.max(1700, body.length * 36);
    const timer = window.setTimeout(() => nextRef.current(), delay);
    return () => window.clearTimeout(timer);
  }, [auto, waiting, typedDone, step, body.length]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setCursor((prev) => (prev.show ? { ...prev, tap: prev.tap + 1 } : prev));
    }, 980);
    return () => window.clearTimeout(timer);
  }, [step]);

  useEffect(() => {
    const node = cardRef.current;
    if (!node || typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(() => setCardHeight(node.offsetHeight || 220));
    observer.observe(node);
    setCardHeight(node.offsetHeight || 220);
    return () => observer.disconnect();
  }, [step, waiting]);

  useEffect(() => {
    const target = current.target;
    if (!target) {
      setSpot(null);
      setCursor((prev) => ({ ...prev, show: false }));
      return undefined;
    }
    let frame = 0;
    const measure = () => {
      const node = Array.from(document.querySelectorAll('[data-mail="' + target + '"]')).find((item) => {
        const rect = item.getBoundingClientRect();
        return rect.width > 2 && rect.height > 2;
      });
      if (!node) return;
      const rect = node.getBoundingClientRect();
      const pad = 12;
      setSpot({
        left: Math.max(8, rect.left - pad),
        top: Math.max(8, rect.top - pad),
        width: rect.width + pad * 2,
        height: rect.height + pad * 2,
        borderRadius: 18,
      });
      setCursor((prev) => ({
        ...prev,
        x: rect.left + Math.min(rect.width * 0.72, rect.width - 18),
        y: rect.top + rect.height / 2,
        show: true,
      }));
    };
    measure();
    const onMove = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };
    window.addEventListener("resize", onMove);
    window.addEventListener("scroll", onMove, true);
    const timer = window.setInterval(measure, 400);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", onMove);
      window.removeEventListener("scroll", onMove, true);
      window.clearInterval(timer);
    };
  }, [current.target, step]);

  useEffect(() => {
    if (!current.target) return undefined;
    const node = Array.from(document.querySelectorAll('[data-mail="' + current.target + '"]')).find((item) => {
      const rect = item.getBoundingClientRect();
      return rect.width > 2 && rect.height > 2;
    });
    node?.scrollIntoView({ block: "center", behavior: "smooth" });
    return undefined;
  }, [current.target, step]);

  const progress = ((step + 1) / MAIL_TOUR.length) * 100;
  const card = placeCard(spot, box.w, box.h, cardHeight);
  const shown = typedDone ? body : body.slice(0, typed);
  const dim = spot || { left: box.w / 2, top: box.h / 2, width: 0, height: 0, borderRadius: 0 };
  return createPortal(
    <div className="tour-root mail-tour" role="dialog" aria-label="Mail tour">
      <div className="tour-dim" style={dim} />
      <div className="tour-ring" style={{ ...dim, opacity: spot ? 1 : 0 }} />
      <div
        ref={cardRef}
        className="tour-card"
        style={{ left: card.left, top: card.top, width: card.width }}
      >
        <div className="tour-progress">
          <span style={{ width: progress + "%" }} />
        </div>
        <div className="flex gap-3.5 p-4">
          <div className="tour-face">
            <img src={portrait} alt="" draggable={false} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="mb-1 flex items-center justify-between gap-3">
              <span className="text-[10.5px] uppercase tracking-[0.18em] text-[var(--faint)]">{current.kicker}</span>
              <button type="button" onClick={onSkip} className="text-[11px] text-[var(--faint)] hover:text-[var(--ink)]">
                Skip
              </button>
            </div>
            <div key={current.id}>
              <h3 className="text-[18px] leading-[1.25] tracking-[-0.01em] text-[var(--ink)]">{current.title}</h3>
              <p
                className="mt-1.5 min-h-[3.2em] text-[13.5px] leading-[1.6] text-[var(--muted)]"
                onClick={() => setTypedDone(true)}
              >
                {shown}
                {!typedDone && <span className="tour-caret" />}
              </p>
            </div>
            {waiting && (
              <div className="mt-2 flex items-center gap-2 text-[12px] text-[var(--amber)]">
                <span className="relative inline-flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[var(--amber)] opacity-70" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-[var(--amber)]" />
                </span>
                <span>{current.wait}</span>
              </div>
            )}
            <div className="mt-3.5 flex flex-wrap items-center gap-2">
              {step > 0 && !waiting && (
                <button
                  type="button"
                  onClick={onBack}
                  className="h-9 rounded-lg border border-[var(--stroke)] px-3 text-[12.5px] text-[var(--ink)] hover:bg-[var(--hover)]"
                >
                  Back
                </button>
              )}
              <button
                type="button"
                onClick={() => setAuto((value) => !value)}
                className={`h-9 rounded-lg border px-2.5 text-[12px] ${
                  auto ? "border-[var(--accent)] text-[var(--accent)]" : "border-[var(--stroke)] text-[var(--muted)] hover:bg-[var(--hover)]"
                }`}
              >
                Autoplay{auto ? " · on" : ""}
              </button>
              <span className="flex-1 text-[11px] tabular-nums text-[var(--faint)]">
                {step + 1} / {MAIL_TOUR.length}
              </span>
              {!waiting && (
                <button
                  type="button"
                  onClick={onNext}
                  className="h-9 rounded-lg bg-[var(--accent)] px-4 text-[13px] text-[var(--bg)]"
                >
                  {current.next}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
      <div className="tour-cursor" style={{ left: cursor.x, top: cursor.y, opacity: cursor.show ? 1 : 0 }} aria-hidden="true">
        {cursor.tap > 0 && <span key={cursor.tap} className="tour-tap" />}
        <svg width="22" height="26" viewBox="0 0 22 26" fill="none">
          <path d="M2 2v19l5.2-4.6 3.4 7.4 3.4-1.6-3.4-7.2H18L2 2z" fill="#fff" stroke="#141210" strokeWidth="1.6" strokeLinejoin="round" />
        </svg>
      </div>
    </div>,
    document.body,
  );
}
