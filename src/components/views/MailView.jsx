import { useCallback, useEffect, useState } from "react";
import { useIdentity } from "../../Identity.jsx";
import { Icon } from "../Icons.jsx";
import {
  listMail,
  loginMessage,
  mailboxFor,
  openMailSession,
  readMail,
  readMailToken,
  sendMail,
  writeMailToken,
} from "../../mailApi.js";

const FOLDERS = [
  { id: "inbox", label: "Inbox" },
  { id: "sent", label: "Sent" },
];

function when(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

export default function MailView() {
  const { address, isConnected, signMessageAsync, openLogin } = useIdentity();
  const mailbox = isConnected && address ? mailboxFor(address) : "";
  const [token, setToken] = useState("");
  const [folder, setFolder] = useState("inbox");
  const [rows, setRows] = useState([]);
  const [selectedId, setSelectedId] = useState("");
  const [message, setMessage] = useState(null);
  const [composing, setComposing] = useState(false);
  const [to, setTo] = useState("");
  const [subject, setSubject] = useState("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    setToken(address ? readMailToken(address) : "");
    setRows([]);
    setSelectedId("");
    setMessage(null);
    setComposing(false);
    setError("");
  }, [address]);

  const refresh = useCallback(async () => {
    if (!token) return;
    const data = await listMail(token, folder);
    setRows(Array.isArray(data.messages) ? data.messages : []);
  }, [token, folder]);

  useEffect(() => {
    if (!token) return undefined;
    let stop = false;
    const run = () => {
      refresh().catch((err) => {
        if (!stop) setError(err.message || "Could not load mail.");
      });
    };
    run();
    const timer = window.setInterval(run, 15000);
    return () => {
      stop = true;
      window.clearInterval(timer);
    };
  }, [token, refresh]);

  useEffect(() => {
    if (!token || !selectedId || composing) {
      if (!selectedId) setMessage(null);
      return undefined;
    }
    let stop = false;
    readMail(token, selectedId)
      .then((data) => {
        if (!stop) setMessage(data);
      })
      .catch((err) => {
        if (!stop) setError(err.message || "Could not open that message.");
      });
    return () => {
      stop = true;
    };
  }, [token, selectedId, composing]);

  const openMailbox = async () => {
    setBusy("Opening mailbox");
    setError("");
    try {
      const messageText = loginMessage(address);
      const signature = await signMessageAsync({ message: messageText });
      const session = await openMailSession({ address, signature });
      writeMailToken(address, session.token, session.mailbox);
      setToken(session.token);
    } catch (err) {
      setError(err?.message || "The wallet did not open this mailbox.");
    } finally {
      setBusy("");
    }
  };

  const deliver = async () => {
    setBusy("Sending");
    setError("");
    try {
      await sendMail(token, { to, subject, text });
      setComposing(false);
      setTo("");
      setSubject("");
      setText("");
      setFolder("sent");
      setSelectedId("");
    } catch (err) {
      setError(err.message || "Could not send.");
    } finally {
      setBusy("");
    }
  };

  if (!isConnected || !address) {
    return (
      <div className="flex min-h-0 flex-1 items-center justify-center px-6">
        <div className="max-w-md text-center">
          <div className="text-[20px]">Mail</div>
          <p className="mt-2 text-[13.5px] leading-relaxed text-[var(--muted)]">
            Your address is your wallet, at @useroot.sh. Log in to open it.
          </p>
          <button
            type="button"
            onClick={() => openLogin()}
            className="mt-5 h-9 rounded-lg bg-[var(--accent)] px-3.5 text-[12.5px] text-[var(--bg)]"
          >
            Log in
          </button>
        </div>
      </div>
    );
  }

  if (!token) {
    return (
      <div className="flex min-h-0 flex-1 items-center justify-center px-6">
        <div className="max-w-md text-center">
          <div className="text-[20px]">Open your mailbox</div>
          <p className="mt-2 break-all text-[13.5px] leading-relaxed text-[var(--muted)]">{mailbox}</p>
          <p className="mt-2 text-[13px] leading-relaxed text-[var(--muted)]">
            One wallet signature opens it. The signature is not a payment.
          </p>
          {error && <p className="mt-3 text-[12.5px] text-[var(--muted)]">{error}</p>}
          <button
            type="button"
            disabled={Boolean(busy)}
            onClick={openMailbox}
            className="mt-5 h-9 rounded-lg bg-[var(--accent)] px-3.5 text-[12.5px] text-[var(--bg)] disabled:opacity-60"
          >
            {busy || "Open mailbox"}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center gap-3 border-b border-[var(--stroke-soft)] px-4 py-3">
        <div className="min-w-0">
          <div className="text-[13px]">Mail</div>
          <div className="truncate text-[11.5px] text-[var(--faint)]">{mailbox}</div>
        </div>
        <button
          type="button"
          onClick={() => {
            setComposing(true);
            setSelectedId("");
            setMessage(null);
          }}
          className="ml-auto h-9 rounded-lg bg-[var(--accent)] px-3.5 text-[12.5px] text-[var(--bg)]"
        >
          Compose
        </button>
      </div>
      {error && <div className="border-b border-[var(--stroke-soft)] px-4 py-2 text-[12.5px] text-[var(--muted)]">{error}</div>}
      <div className="flex min-h-0 flex-1">
        <aside className="hidden w-[168px] shrink-0 border-r border-[var(--stroke-soft)] p-2 md:block">
          {FOLDERS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setFolder(item.id);
                setComposing(false);
                setSelectedId("");
              }}
              className={`flex h-9 w-full items-center rounded-lg px-3 text-left text-[13px] ${
                folder === item.id && !composing ? "bg-[var(--sidebar-sel)] text-[var(--ink)]" : "text-[var(--muted)] hover:bg-[var(--hover)]"
              }`}
            >
              {item.label}
            </button>
          ))}
        </aside>
        <div className="flex w-full min-w-0 flex-col border-r border-[var(--stroke-soft)] md:w-[320px] md:shrink-0">
          <div className="flex gap-1 border-b border-[var(--stroke-soft)] p-2 md:hidden">
            {FOLDERS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setFolder(item.id);
                  setComposing(false);
                  setSelectedId("");
                }}
                className={`h-8 rounded-lg px-3 text-[12.5px] ${folder === item.id ? "bg-[var(--sidebar-sel)]" : "text-[var(--muted)]"}`}
              >
                {item.label}
              </button>
            ))}
          </div>
          <div className="scroll-thin min-h-0 flex-1 overflow-y-auto">
            {rows.length === 0 && <div className="px-4 py-6 text-[12.5px] text-[var(--muted)]">Nothing in {folder}.</div>}
            {rows.map((row) => (
              <button
                key={row.id}
                type="button"
                onClick={() => {
                  setComposing(false);
                  setSelectedId(row.id);
                }}
                className={`block w-full border-b border-[var(--stroke-soft)] px-4 py-3 text-left hover:bg-[var(--hover)] ${
                  selectedId === row.id ? "bg-[var(--sidebar-sel)]" : ""
                }`}
              >
                <div className="flex items-baseline justify-between gap-3">
                  <span className={`truncate text-[13px] ${row.unread ? "font-medium" : ""}`}>{row.from || row.to?.[0] || "Mail"}</span>
                  <span className="shrink-0 text-[11px] text-[var(--faint)]">{when(row.receivedUtc)}</span>
                </div>
                <div className="truncate text-[12.5px]">{row.subject || "(no subject)"}</div>
              </button>
            ))}
          </div>
        </div>
        <section className="hidden min-w-0 flex-1 md:flex md:flex-col">
          {composing ? (
            <Compose to={to} subject={subject} text={text} busy={busy} onTo={setTo} onSubject={setSubject} onText={setText} onSend={deliver} />
          ) : message ? (
            <Reader message={message} />
          ) : (
            <div className="flex flex-1 items-center justify-center text-[13px] text-[var(--muted)]">
              <span className="inline-flex items-center gap-2">
                <Icon name="mail" size={16} />
                Select a message
              </span>
            </div>
          )}
        </section>
      </div>
      <div className="min-h-0 flex-1 border-t border-[var(--stroke-soft)] md:hidden">
        {composing ? (
          <Compose to={to} subject={subject} text={text} busy={busy} onTo={setTo} onSubject={setSubject} onText={setText} onSend={deliver} />
        ) : message ? (
          <Reader message={message} />
        ) : null}
      </div>
    </div>
  );
}

function Reader({ message }) {
  return (
    <div className="scroll-thin min-h-0 flex-1 overflow-y-auto px-5 py-4">
      <div className="text-[16px]">{message.subject || "(no subject)"}</div>
      <div className="mt-1 text-[12px] text-[var(--faint)]">
        {message.from} · {when(message.receivedUtc)} · Encrypted on the server
      </div>
      <pre className="mt-4 whitespace-pre-wrap font-sans text-[14px] leading-relaxed">{message.text || message.html || ""}</pre>
    </div>
  );
}

function Compose({ to, subject, text, busy, onTo, onSubject, onText, onSend }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 px-5 py-4">
      <input
        value={to}
        onChange={(event) => onTo(event.target.value)}
        placeholder="wallet@useroot.sh"
        className="h-10 rounded-lg border border-[var(--stroke)] bg-[var(--input)] px-3 text-[14px] outline-none"
      />
      <input
        value={subject}
        onChange={(event) => onSubject(event.target.value)}
        placeholder="Subject"
        className="h-10 rounded-lg border border-[var(--stroke)] bg-[var(--input)] px-3 text-[14px] outline-none"
      />
      <textarea
        value={text}
        onChange={(event) => onText(event.target.value)}
        placeholder="Message"
        className="min-h-[160px] flex-1 resize-none rounded-lg border border-[var(--stroke)] bg-[var(--input)] px-3 py-2 text-[14px] outline-none"
      />
      <div>
        <button
          type="button"
          disabled={Boolean(busy)}
          onClick={onSend}
          className="h-9 rounded-lg bg-[var(--accent)] px-3.5 text-[12.5px] text-[var(--bg)] disabled:opacity-60"
        >
          {busy || "Send"}
        </button>
      </div>
    </div>
  );
}
