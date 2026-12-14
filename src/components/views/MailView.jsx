import { useCallback, useEffect, useMemo, useState } from "react";
import { useIdentity } from "../../Identity.jsx";
import { Icon } from "../Icons.jsx";
import {
  clearMailToken,
  listMail,
  loginMessage,
  mailInfo,
  mailboxFor,
  openMailSession,
  readMail,
  readMailToken,
  sendMail,
  writeMailToken,
} from "../../mailApi.js";

const FOLDERS = [
  { id: "inbox", label: "Inbox", icon: "mail" },
  { id: "sent", label: "Sent", icon: "send" },
];

function shortBox(value) {
  const raw = String(value || "");
  const at = raw.indexOf("@");
  const local = at >= 0 ? raw.slice(0, at) : raw;
  const domain = at >= 0 ? raw.slice(at) : "";
  if (local.length <= 14) return raw;
  return local.slice(0, 6) + "…" + local.slice(-4) + domain;
}

function mark(value) {
  const local = String(value || "").split("@")[0].replace(/^0x/i, "");
  return (local.slice(0, 2) || "•").toUpperCase();
}

function when(value, withTime) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const now = new Date();
  if (!withTime && date.toDateString() === now.toDateString()) {
    return date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  }
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: withTime ? "numeric" : undefined,
    minute: withTime ? "2-digit" : undefined,
  });
}

function peerOf(row, folder) {
  if (folder === "sent") return row.to?.[0] || "";
  return row.from || "";
}

export default function MailView() {
  const { address, isConnected, signMessageAsync, openLogin } = useIdentity();
  const mailbox = isConnected && address ? mailboxFor(address) : "";
  const [token, setToken] = useState("");
  const [folder, setFolder] = useState("inbox");
  const [rows, setRows] = useState([]);
  const [counts, setCounts] = useState({ inbox: 0, sent: 0 });
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState("");
  const [message, setMessage] = useState(null);
  const [composing, setComposing] = useState(false);
  const [to, setTo] = useState("");
  const [subject, setSubject] = useState("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState("");
  const [client, setClient] = useState(null);

  useEffect(() => {
    if (!token) {
      setClient(null);
      return undefined;
    }
    let stop = false;
    mailInfo()
      .then((data) => {
        if (!stop) setClient(data);
      })
      .catch(() => {
        if (!stop) setClient(null);
      });
    return () => {
      stop = true;
    };
  }, [token]);

  useEffect(() => {
    setToken(address ? readMailToken(address) : "");
    setRows([]);
    setCounts({ inbox: 0, sent: 0 });
    setQuery("");
    setSelectedId("");
    setMessage(null);
    setComposing(false);
    setError("");
  }, [address]);

  const loseSession = useCallback(
    (err) => {
      if (err?.status !== 401) return false;
      if (address) clearMailToken(address);
      setToken("");
      setRows([]);
      setMessage(null);
      setComposing(false);
      setError("Sign once to open this mailbox.");
      return true;
    },
    [address],
  );

  const refresh = useCallback(async () => {
    if (!token) return;
    const other = folder === "inbox" ? "sent" : "inbox";
    const [current, rest] = await Promise.all([listMail(token, folder), listMail(token, other)]);
    const currentRows = Array.isArray(current.messages) ? current.messages : [];
    const otherRows = Array.isArray(rest.messages) ? rest.messages : [];
    setRows(currentRows);
    setCounts({
      [folder]: currentRows.length,
      [other]: otherRows.length,
    });
  }, [token, folder]);

  useEffect(() => {
    if (!token) return undefined;
    let stop = false;
    const run = () => {
      refresh().catch((err) => {
        if (stop || loseSession(err)) return;
        setError(err.message || "Could not load mail.");
      });
    };
    run();
    const timer = window.setInterval(run, 15000);
    return () => {
      stop = true;
      window.clearInterval(timer);
    };
  }, [token, refresh, loseSession]);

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
        if (stop || loseSession(err)) return;
        setError(err.message || "Could not open that message.");
      });
    return () => {
      stop = true;
    };
  }, [token, selectedId, composing, loseSession]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((row) =>
      [row.from, ...(row.to || []), row.subject].join(" ").toLowerCase().includes(q),
    );
  }, [rows, query]);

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
      setQuery("");
    } catch (err) {
      if (!loseSession(err)) setError(err.message || "Could not send.");
    } finally {
      setBusy("");
    }
  };

  const startCompose = () => {
    setComposing(true);
    setSelectedId("");
    setMessage(null);
    setError("");
  };

  const pickFolder = (id) => {
    setFolder(id);
    setComposing(false);
    setSelectedId("");
    setQuery("");
  };

  const copyText = async (value, kind) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(kind);
      window.setTimeout(() => setCopied(""), 1200);
    } catch {
      setCopied("");
    }
  };

  if (!isConnected || !address) {
    return (
      <Gate
        title="Mail"
        body="Your address is your wallet, at @useroot.sh. Log in to open it."
        action="Log in"
        onAction={() => openLogin()}
      />
    );
  }

  if (!token) {
    return (
      <Gate
        title="Open your mailbox"
        address={mailbox}
        body="One wallet signature opens it. The signature is not a payment."
        error={error}
        action={busy || "Open mailbox"}
        disabled={Boolean(busy)}
        onAction={openMailbox}
      />
    );
  }

  const detailOpen = composing || Boolean(message);
  const folderLabel = FOLDERS.find((item) => item.id === folder)?.label || "Inbox";

  return (
    <div className="flex min-h-0 flex-1 gap-3 p-3 md:p-4">
      <aside className="frost-panel hidden w-[228px] shrink-0 flex-col rounded-2xl border border-[var(--stroke)] md:flex">
        <div className="p-3 pb-2">
          <button
            type="button"
            onClick={startCompose}
            className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent)] text-[13px] text-[var(--bg)]"
          >
            <Icon name="edit" size={15} />
            Compose
          </button>
        </div>
        <nav className="flex flex-col gap-0.5 px-2">
          {FOLDERS.map((item) => {
            const active = folder === item.id && !composing;
            const count = counts[item.id] || 0;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => pickFolder(item.id)}
                className={`flex h-10 items-center gap-2.5 rounded-xl px-3 text-left text-[13px] ${
                  active ? "bg-[var(--sidebar-sel)] text-[var(--ink)]" : "text-[var(--muted)] hover:bg-[var(--hover)]"
                }`}
              >
                <Icon name={item.icon} size={15} />
                <span className="flex-1">{item.label}</span>
                {count > 0 && (
                  <span className={`text-[11px] tabular-nums ${active ? "text-[var(--ink)]" : "text-[var(--faint)]"}`}>{count}</span>
                )}
              </button>
            );
          })}
        </nav>
        <button
          type="button"
          onClick={() => copyText(mailbox, "address")}
          title={mailbox}
          className="mx-3 mb-3 mt-auto rounded-xl border border-[var(--stroke-soft)] px-3 py-2.5 text-left hover:bg-[var(--hover)]"
        >
          <div className="flex items-center gap-1.5 text-[11px] text-[var(--faint)]">
            <Icon name="lock" size={12} />
            {copied === "address" ? "Copied" : "Encrypted"}
          </div>
          <div className="mt-1 truncate text-[12.5px] text-[var(--ink)]">{shortBox(mailbox)}</div>
        </button>
        {client?.imap ? (
          <div className="mx-3 mb-3 rounded-xl border border-[var(--stroke-soft)] px-3 py-2.5">
            <div className="text-[11px] text-[var(--faint)]">Mail client</div>
            <div className="mt-1 text-[12px] text-[var(--ink)]">{client.host}</div>
            <div className="mt-0.5 text-[11.5px] text-[var(--muted)]">IMAP {client.imap} · SMTP {client.submit}</div>
            <button
              type="button"
              onClick={() => copyText(token, "password")}
              className="mt-2 text-[12px] text-[var(--ink)] underline-offset-2 hover:underline"
            >
              {copied === "password" ? "Password copied" : "Copy password"}
            </button>
          </div>
        ) : null}
      </aside>

      <div className="frost-panel flex min-h-0 min-w-0 flex-1 overflow-hidden rounded-2xl border border-[var(--stroke)]">
        <div className={`${detailOpen ? "hidden md:flex" : "flex"} min-h-0 w-full flex-col md:w-[340px] md:shrink-0 md:border-r md:border-[var(--stroke-soft)]`}>
          <div className="flex items-center gap-2 border-b border-[var(--stroke-soft)] px-3 py-3">
            <div className="min-w-0 md:hidden">
              <button
                type="button"
                onClick={startCompose}
                className="flex h-9 items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 text-[12.5px] text-[var(--bg)]"
              >
                <Icon name="edit" size={14} />
                Compose
              </button>
            </div>
            <label className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-lg border border-[var(--stroke)] bg-[var(--input)] px-2.5">
              <Icon name="search" size={14} className="shrink-0 text-[var(--faint)]" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={"Search " + folderLabel.toLowerCase()}
                className="min-w-0 flex-1 bg-transparent text-[13px] outline-none placeholder:text-[var(--faint)]"
              />
            </label>
          </div>
          <div className="flex gap-1 px-3 pt-2 md:hidden">
            {FOLDERS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => pickFolder(item.id)}
                className={`h-8 rounded-lg px-3 text-[12.5px] ${
                  folder === item.id && !composing ? "bg-[var(--sidebar-sel)] text-[var(--ink)]" : "text-[var(--muted)]"
                }`}
              >
                {item.label}
                {counts[item.id] > 0 ? " " + counts[item.id] : ""}
              </button>
            ))}
          </div>
          <div className="scroll-thin min-h-0 flex-1 overflow-y-auto">
            {visible.length === 0 ? (
              <EmptyList folder={folderLabel} searching={Boolean(query.trim())} />
            ) : (
              visible.map((row) => {
                const who = peerOf(row, folder);
                const active = selectedId === row.id && !composing;
                return (
                  <button
                    key={row.id}
                    type="button"
                    onClick={() => {
                      setComposing(false);
                      setSelectedId(row.id);
                      setError("");
                    }}
                    className={`flex w-full gap-3 border-b border-[var(--stroke-soft)] px-3 py-3 text-left hover:bg-[var(--hover)] ${
                      active ? "bg-[var(--sidebar-sel)]" : ""
                    }`}
                  >
                    <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[11px] text-[var(--ink)]">
                      {mark(who)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline justify-between gap-3">
                        <span className={`truncate text-[13px] ${row.unread ? "font-medium" : ""}`}>{shortBox(who) || "Mail"}</span>
                        <span className="shrink-0 text-[11px] text-[var(--faint)]">{when(row.receivedUtc)}</span>
                      </span>
                      <span className={`mt-0.5 block truncate text-[12.5px] ${row.unread ? "text-[var(--ink)]" : "text-[var(--muted)]"}`}>
                        {row.subject || "(no subject)"}
                      </span>
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>

        <section className={`${detailOpen ? "flex" : "hidden md:flex"} min-h-0 min-w-0 flex-1 flex-col`}>
          {error && (
            <div className="border-b border-[var(--stroke-soft)] px-5 py-2 text-[12.5px] text-[var(--muted)]">{error}</div>
          )}
          {composing ? (
            <Compose
              to={to}
              subject={subject}
              text={text}
              busy={busy}
              onTo={setTo}
              onSubject={setSubject}
              onText={setText}
              onSend={deliver}
              onClose={() => setComposing(false)}
            />
          ) : message ? (
            <Reader message={message} onClose={() => { setSelectedId(""); setMessage(null); }} />
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center px-8 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--stroke)] bg-[var(--panel-soft)] text-[var(--muted)]">
                <Icon name="mail" size={20} />
              </span>
              <div className="mt-4 text-[15px]">{rows.length === 0 ? folderLabel + " is clear" : "Select a message"}</div>
              <p className="mt-1 max-w-xs text-[13px] leading-relaxed text-[var(--muted)]">
                {rows.length === 0
                  ? "Write to another wallet address at @useroot.sh."
                  : "Open a message from the list."}
              </p>
              {rows.length === 0 && (
                <button
                  type="button"
                  onClick={startCompose}
                  className="mt-5 flex h-9 items-center gap-2 rounded-lg bg-[var(--accent)] px-3.5 text-[12.5px] text-[var(--bg)]"
                >
                  <Icon name="edit" size={14} />
                  Compose
                </button>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

function Gate({ title, body, address, error, action, onAction, disabled }) {
  return (
    <div className="flex min-h-0 flex-1 items-center justify-center p-6">
      <div className="frost-panel w-full max-w-md rounded-2xl border border-[var(--stroke)] px-6 py-7 text-center">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--stroke)] bg-[var(--panel-soft)]">
          <Icon name="mail" size={20} />
        </span>
        <div className="mt-4 text-[18px]">{title}</div>
        {address && <div className="mt-2 break-all text-[12.5px] text-[var(--muted)]">{address}</div>}
        <p className="mt-2 text-[13.5px] leading-relaxed text-[var(--muted)]">{body}</p>
        {error && <p className="mt-3 text-[12.5px] text-[var(--muted)]">{error}</p>}
        <button
          type="button"
          disabled={disabled}
          onClick={onAction}
          className="mt-5 h-9 rounded-lg bg-[var(--accent)] px-3.5 text-[12.5px] text-[var(--bg)] disabled:opacity-60"
        >
          {action}
        </button>
      </div>
    </div>
  );
}

function EmptyList({ folder, searching }) {
  return (
    <div className="flex h-full min-h-[220px] flex-col items-center justify-center px-6 text-center">
      <div className="text-[13px] text-[var(--ink)]">{searching ? "No matches" : "Nothing in " + folder.toLowerCase()}</div>
      <p className="mt-1 text-[12.5px] leading-relaxed text-[var(--muted)]">
        {searching ? "Try a wallet address or a subject." : "New mail shows up in this list."}
      </p>
    </div>
  );
}

function Reader({ message, onClose }) {
  const people = (message.to || []).map(shortBox).join(", ");
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-start gap-3 border-b border-[var(--stroke-soft)] px-4 py-4 md:px-6">
        <button
          type="button"
          onClick={onClose}
          className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--muted)] hover:bg-[var(--hover)] md:hidden"
          aria-label="Back to messages"
        >
          <Icon name="chevron" size={16} className="rotate-90" />
        </button>
        <div className="min-w-0 flex-1">
          <div className="text-[17px] leading-snug">{message.subject || "(no subject)"}</div>
          <div className="mt-2 flex items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[11px]">
              {mark(message.from)}
            </span>
            <div className="min-w-0">
              <div className="truncate text-[13px]">{shortBox(message.from)}</div>
              <div className="truncate text-[11.5px] text-[var(--faint)]">
                To {people || "you"} · {when(message.receivedUtc, true)}
              </div>
            </div>
          </div>
        </div>
        <span className="hidden shrink-0 items-center gap-1.5 rounded-full border border-[var(--stroke)] px-2.5 py-1 text-[11px] text-[var(--faint)] sm:inline-flex">
          <Icon name="lock" size={12} />
          Encrypted
        </span>
      </div>
      <pre className="scroll-thin min-h-0 flex-1 overflow-y-auto whitespace-pre-wrap px-5 py-5 font-sans text-[14.5px] leading-relaxed md:px-6">
        {message.text || message.html || ""}
      </pre>
    </div>
  );
}

function Compose({ to, subject, text, busy, onTo, onSubject, onText, onSend, onClose }) {
  const ready = to.trim().length > 0 && (subject.trim().length > 0 || text.trim().length > 0);
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center gap-2 border-b border-[var(--stroke-soft)] px-4 py-3 md:px-5">
        <button
          type="button"
          onClick={onClose}
          className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--muted)] hover:bg-[var(--hover)] md:hidden"
          aria-label="Back to messages"
        >
          <Icon name="chevron" size={16} className="rotate-90" />
        </button>
        <div className="text-[15px]">New message</div>
        <button type="button" onClick={onClose} className="ml-auto hidden h-8 rounded-lg px-2.5 text-[12.5px] text-[var(--muted)] hover:bg-[var(--hover)] md:inline-flex">
          Cancel
        </button>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-3 px-4 py-4 md:px-5">
        <Field label="To" value={to} onChange={onTo} placeholder="name@gmail.com" />
        <Field label="Subject" value={subject} onChange={onSubject} placeholder="Subject" />
        <label className="flex min-h-0 flex-1 flex-col">
          <span className="mb-1.5 text-[11px] text-[var(--faint)]">Message</span>
          <textarea
            value={text}
            onChange={(event) => onText(event.target.value)}
            placeholder="Write a message"
            className="min-h-[180px] flex-1 resize-none rounded-xl border border-[var(--stroke)] bg-[var(--input)] px-3 py-2.5 text-[14px] leading-relaxed outline-none"
          />
        </label>
      </div>
      <div className="flex items-center justify-between gap-3 border-t border-[var(--stroke-soft)] px-4 py-3 md:px-5">
        <span className="text-[11.5px] text-[var(--faint)]">
          {to.includes("@") && !to.toLowerCase().trim().endsWith("@useroot.sh")
            ? "Sends to that inbox"
            : "Wallets stay here. Any other address is sent as email."}
        </span>
        <button
          type="button"
          disabled={Boolean(busy) || !ready}
          onClick={onSend}
          className="flex h-9 items-center gap-2 rounded-lg bg-[var(--accent)] px-3.5 text-[12.5px] text-[var(--bg)] disabled:opacity-50"
        >
          <Icon name="send" size={14} />
          {busy || "Send"}
        </button>
      </div>
    </div>
  );
}

function Field({ label, value, onChange, placeholder }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[11px] text-[var(--faint)]">{label}</span>
      <input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className="h-10 w-full rounded-xl border border-[var(--stroke)] bg-[var(--input)] px-3 text-[14px] outline-none"
      />
    </label>
  );
}
