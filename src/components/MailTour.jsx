import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import portrait from "../assets/avatar.png";

export const MAIL_TOUR_SEEN = "root-mail-tour-seen";

export const MAIL_TOUR = [
  {
    id: "hello",
    kicker: "Mail",
    title: "This is your mailbox",
    body: "A short tour. You'll send a practice letter and get a practice reply. Neither one leaves this page.",
    next: "Start",
  },
  {
    id: "address",
    kicker: "Address",
    title: "The address is your wallet",
    body: "Mail to this address stays on Root. Any other address is sent out as email.",
    target: "address",
    next: "Next",
  },
  {
    id: "write",
    kicker: "Practice",
    title: "Write a test letter",
    body: "It's addressed to tour@useroot.sh. Sending it only plays the mock.",
    target: "compose",
    phase: "compose",
    next: "Send practice",
  },
  {
    id: "sent",
    kicker: "Sent",
    title: "It's in Sent",
    body: "The letter is filed here. Your real Sent folder is unchanged.",
    target: "list",
    phase: "sent",
    next: "Next",
  },
  {
    id: "inbox",
    kicker: "Inbox",
    title: "A reply arrived",
    body: "tour@useroot.sh wrote back. This message is a mock, so you can see an arrival.",
    target: "list",
    phase: "inbox",
    next: "Open it",
  },
  {
    id: "read",
    kicker: "Reading",
    title: "That's the letter",
    body: "Same desk as a real message. When the tour ends, your own mail is still here.",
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

export const PRACTICE_TO = "tour@useroot.sh";
export const PRACTICE_SUBJECT = "Test from Root";
export const PRACTICE_TEXT = "This is a practice letter. It stays on this page.";

export function practiceSent(mailbox) {
  return {
    id: "practice-sent",
    from: mailbox,
    to: [PRACTICE_TO],
    subject: PRACTICE_SUBJECT,
    text: PRACTICE_TEXT,
    receivedUtc: new Date().toISOString(),
    unread: false,
  };
}

export function practiceInbox(mailbox) {
  return {
    id: "practice-in",
    from: PRACTICE_TO,
    to: [mailbox],
    subject: "Re: " + PRACTICE_SUBJECT,
    text: "Got it.\n\nThis reply is a mock, so the inbox can show you what arriving mail looks like. Nothing was delivered.",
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

export default function MailTour({ step, onBack, onNext, onSkip }) {
  const current = MAIL_TOUR[step] || MAIL_TOUR[0];
  const [spot, setSpot] = useState(null);

  useEffect(() => {
    const target = current.target;
    if (!target) {
      setSpot(null);
      return undefined;
    }
    let frame = 0;
    const measure = () => {
      const node = Array.from(document.querySelectorAll('[data-mail="' + target + '"]')).find((item) => {
        const box = item.getBoundingClientRect();
        return box.width > 2 && box.height > 2;
      });
      if (!node) {
        setSpot(null);
        return;
      }
      const box = node.getBoundingClientRect();
      const pad = 6;
      setSpot({
        left: Math.max(8, box.left - pad),
        top: Math.max(8, box.top - pad),
        width: box.width + pad * 2,
        height: box.height + pad * 2,
        borderRadius: 16,
        zIndex: 70,
      });
    };
    measure();
    const onMove = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };
    window.addEventListener("resize", onMove);
    window.addEventListener("scroll", onMove, true);
    const timer = window.setInterval(measure, 500);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", onMove);
      window.removeEventListener("scroll", onMove, true);
      window.clearInterval(timer);
    };
  }, [current.target, step]);

  useEffect(() => {
    if (!current.target) return undefined;
    const node = document.querySelector('[data-mail="' + current.target + '"]');
    node?.scrollIntoView({ block: "nearest" });
    return undefined;
  }, [current.target, step]);

  const progress = ((step + 1) / MAIL_TOUR.length) * 100;
  return createPortal(
    <>
      {spot && <div className="tour-ring" style={spot} />}
      <div
        className="tour-card"
        role="dialog"
        aria-label="Mail tour"
        style={{ right: 20, bottom: 20, width: "min(360px, calc(100vw - 28px))", zIndex: 80 }}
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
            <div key={current.id} className="tour-rise">
              <h3 className="text-[18px] leading-[1.25] tracking-[-0.01em] text-[var(--ink)]">{current.title}</h3>
              <p className="mt-1.5 text-[13.5px] leading-[1.6] text-[var(--muted)]">{current.body}</p>
            </div>
            <div className="mt-3.5 flex items-center gap-2">
              {step > 0 && (
                <button
                  type="button"
                  onClick={onBack}
                  className="h-9 rounded-lg border border-[var(--stroke)] px-3 text-[12.5px] text-[var(--ink)] hover:bg-[var(--hover)]"
                >
                  Back
                </button>
              )}
              <span className="flex-1 text-[11px] tabular-nums text-[var(--faint)]">
                {step + 1} / {MAIL_TOUR.length}
              </span>
              <button
                type="button"
                onClick={onNext}
                className="h-9 rounded-lg bg-[var(--accent)] px-4 text-[13px] text-[var(--bg)]"
              >
                {current.next}
              </button>
            </div>
          </div>
        </div>
      </div>
    </>,
    document.body,
  );
}
