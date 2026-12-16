import { useCallback, useEffect, useMemo, useState } from "react";
import { useIdentity } from "../../Identity.jsx";
import { Icon } from "../Icons.jsx";
import {
  appleMailProfile,
  clearMailToken,
  createMailKey,
  downloadText,
  listMail,
  listMailKeys,
  loginMessage,
  mailInfo,
  mailboxFor,
  openMailSession,
  readMail,
  readMailToken,
  revokeMailKey,
  sendMail,
  writeMailToken,
} from "../../mailApi.js";
import MailTour, {
  MAIL_TOUR,
  WELCOME_SUBJECT,
  WELCOME_TEXT,
  WELCOME_TO,
  mailTourSeen,
  markMailTourSeen,
  welcomeInbox,
  welcomeSent,
} from "../MailTour.jsx";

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
  const [connect, setConnect] = useState("");
  const [keys, setKeys] = useState([]);
  const [freshKey, setFreshKey] = useState("");
  const [freshId, setFreshId] = useState("");
  const [tourOpen, setTourOpen] = useState(false);
  const [tourStep, setTourStep] = useState(0);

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
    setConnect("");
    setKeys([]);
    setFreshKey("");
    setFreshId("");
    setTourOpen(false);
    setTourStep(0);
    setError("");
  }, [address]);

  useEffect(() => {
    if (token && !mailTourSeen()) {
      setTourOpen(true);
      setTourStep(0);
    }
  }, [token]);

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

  const phase = tourOpen ? MAIL_TOUR[tourStep]?.phase || "" : "";

  useEffect(() => {
    if (!tourOpen) return undefined;
    if (phase === "compose") {
      setComposing(true);
      setConnect("");
      setSelectedId("");
      setMessage(null);
      setQuery("");
      setTo(WELCOME_TO);
      setSubject(WELCOME_SUBJECT);
      setText(WELCOME_TEXT);
    } else if (phase === "sent") {
      setComposing(false);
      setConnect("");
      setFolder("sent");
      setSelectedId("");
      setMessage(null);
      setQuery("");
    } else if (phase === "inbox") {
      setComposing(false);
      setConnect("");
      setFolder("inbox");
      setSelectedId("");
      setMessage(null);
      setQuery("");
    } else if (phase === "read") {
      setComposing(false);
      setConnect("");
      setFolder("inbox");
      setQuery("");
      setSelectedId("welcome-in");
      setMessage(welcomeInbox(mailbox));
    } else if (phase === "apps" || phase === "api") {
      setComposing(false);
      setSelectedId("");
      setMessage(null);
      setConnect(phase);
    } else {
      setComposing(false);
      setConnect("");
      setSelectedId("");
      setMessage(null);
    }
    return undefined;
  }, [tourOpen, tourStep, phase, mailbox]);

  useEffect(() => {
    if (!token || !connect) return undefined;
    let stop = false;
    listMailKeys(token)
      .then((data) => {
        if (!stop) setKeys(Array.isArray(data.keys) ? data.keys : []);
      })
      .catch((err) => {
        if (stop || loseSession(err)) return;
        setError(err.message || "Could not load API keys.");
      });
    return () => {
      stop = true;
    };
  }, [token, connect, freshKey, loseSession]);

  useEffect(() => {
    if (!token || !selectedId || composing || selectedId.startsWith("welcome-")) {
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

  const welcome = useMemo(() => {
    if (phase === "sent") return [welcomeSent(mailbox)];
    if (phase === "inbox" || phase === "read") return [welcomeInbox(mailbox)];
    return null;
  }, [phase, mailbox]);
  const listed = welcome || rows;

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return listed;
    return listed.filter((row) =>
      [row.from, ...(row.to || []), row.subject].join(" ").toLowerCase().includes(q),
    );
  }, [listed, query]);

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
    setConnect("");
    setSelectedId("");
    setMessage(null);
    setError("");
  };

  const pickFolder = (id) => {
    setFolder(id);
    setComposing(false);
    setConnect("");
    setSelectedId("");
    setMessage(null);
    setQuery("");
  };

  const openConnect = (tab) => {
    setConnect(tab);
    setComposing(false);
    setSelectedId("");
    setMessage(null);
    setError("");
  };

  const endTour = () => {
    markMailTourSeen();
    setTourOpen(false);
    setTourStep(0);
    setConnect("");
    setComposing(false);
    setSelectedId("");
    setMessage(null);
    setTo((value) => (value === WELCOME_TO ? "" : value));
    setSubject((value) => (value === WELCOME_SUBJECT ? "" : value));
    setText((value) => (value === WELCOME_TEXT ? "" : value));
  };

  const nextTour = () => {
    if (tourStep >= MAIL_TOUR.length - 1) endTour();
    else setTourStep((value) => value + 1);
  };

  const mintKey = async () => {
    setBusy("Creating key");
    setError("");
    try {
      const created = await createMailKey(token);
      setFreshKey(created.key || "");
      setFreshId(created.id || "");
    } catch (err) {
      if (!loseSession(err)) setError(err.message || "Could not create a key.");
    } finally {
      setBusy("");
    }
  };

  const dropKey = async (id) => {
    setError("");
    try {
      await revokeMailKey(token, id);
      if (freshId === id) {
        setFreshKey("");
        setFreshId("");
      }
      const data = await listMailKeys(token);
      setKeys(Array.isArray(data.keys) ? data.keys : []);
    } catch (err) {
      if (!loseSession(err)) setError(err.message || "Could not revoke that key.");
    }
  };

  const mailPassword = freshKey || token;
  const setupText = [
    "Address: " + mailbox,
    "IMAP: " + (client?.host || "") + " port " + (client?.imap || 993) + " SSL",
    "SMTP: " + (client?.host || "") + " port " + (client?.submit || 587) + " STARTTLS",
    "Username: " + mailbox,
    "Password: " + mailPassword,
  ].join("\n");

  const addApple = () => {
    if (!client?.host) return;
    downloadText(
      "root-mail.mobileconfig",
      appleMailProfile({
        mailbox,
        host: client.host,
        imap: client.imap,
        submit: client.submit,
        password: mailPassword,
      }),
      "application/x-apple-aspen-config",
    );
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

  const detailOpen = composing || Boolean(message) || Boolean(connect);
  const folderLabel = FOLDERS.find((item) => item.id === folder)?.label || "Inbox";
  const displayCounts = {
    inbox: phase === "inbox" || phase === "read" ? 1 : counts.inbox || 0,
    sent: phase === "sent" ? 1 : counts.sent || 0,
  };

  return (
    <div className="relative flex min-h-0 flex-1 gap-3 p-3 md:p-4">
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
            const active = folder === item.id && !composing && !connect;
            const count = displayCounts[item.id] || 0;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => pickFolder(item.id)}
                data-mail={"folder-" + item.id}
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
          data-mail="address"
          onClick={() => copyText(mailbox, "address")}
          title={mailbox}
          className="mx-3 mb-2 mt-auto rounded-xl border border-[var(--stroke-soft)] px-3 py-2.5 text-left hover:bg-[var(--hover)]"
        >
          <div className="flex items-center gap-1.5 text-[11px] text-[var(--faint)]">
            <Icon name="lock" size={12} />
            {copied === "address" ? "Copied" : "Encrypted"}
          </div>
          <div className="mt-1 truncate text-[12.5px] text-[var(--ink)]">{shortBox(mailbox)}</div>
        </button>
        <div className="mx-3 mb-3 grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => openConnect("apps")}
            className={`h-9 rounded-lg border text-[12px] ${
              connect === "apps" ? "border-[var(--accent)] text-[var(--ink)]" : "border-[var(--stroke)] text-[var(--muted)] hover:bg-[var(--hover)]"
            }`}
          >
            Mail apps
          </button>
          <button
            type="button"
            onClick={() => openConnect("api")}
            className={`h-9 rounded-lg border text-[12px] ${
              connect === "api" ? "border-[var(--accent)] text-[var(--ink)]" : "border-[var(--stroke)] text-[var(--muted)] hover:bg-[var(--hover)]"
            }`}
          >
            Email API
          </button>
        </div>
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
          <div className="flex gap-1 overflow-x-auto px-3 pt-2 md:hidden">
            <button
              type="button"
              data-mail="address"
              onClick={() => copyText(mailbox, "address")}
              className="h-8 shrink-0 rounded-lg px-2 text-[12px] text-[var(--muted)]"
            >
              {shortBox(mailbox)}
            </button>
            {FOLDERS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => pickFolder(item.id)}
                data-mail={"folder-" + item.id}
                className={`h-8 shrink-0 rounded-lg px-3 text-[12.5px] ${
                  folder === item.id && !composing && !connect ? "bg-[var(--sidebar-sel)] text-[var(--ink)]" : "text-[var(--muted)]"
                }`}
              >
                {item.label}
                {displayCounts[item.id] > 0 ? " " + displayCounts[item.id] : ""}
              </button>
            ))}
            <button type="button" onClick={() => openConnect("apps")} className="h-8 shrink-0 rounded-lg px-3 text-[12.5px] text-[var(--muted)]">
              Apps
            </button>
            <button type="button" onClick={() => openConnect("api")} className="h-8 shrink-0 rounded-lg px-3 text-[12.5px] text-[var(--muted)]">
              API
            </button>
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
                    data-mail={row.id.startsWith("welcome-") ? "row" : undefined}
                    onClick={() => {
                      setComposing(false);
                      setConnect("");
                      setSelectedId(row.id);
                      setError("");
                      if (row.id === "welcome-in") setMessage(welcomeInbox(mailbox));
                      else if (row.id === "welcome-sent") setMessage(welcomeSent(mailbox));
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
          {connect ? (
            <Connect
              tab={connect}
              mailbox={mailbox}
              client={client}
              keys={keys}
              freshKey={freshKey}
              busy={busy}
              copied={copied}
              password={mailPassword}
              setupText={setupText}
              onTab={setConnect}
              onClose={() => setConnect("")}
              onCopy={copyText}
              onApple={addApple}
              onMint={mintKey}
              onRevoke={dropKey}
            />
          ) : composing ? (
            <Compose
              to={to}
              subject={subject}
              text={text}
              busy={busy}
              locked={phase === "compose"}
              onTo={setTo}
              onSubject={setSubject}
              onText={setText}
              onSend={phase === "compose" ? nextTour : deliver}
              onClose={() => setComposing(false)}
            />
          ) : message ? (
            <Reader message={message} onClose={() => { setSelectedId(""); setMessage(null); }} />
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center px-8 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--stroke)] bg-[var(--panel-soft)] text-[var(--muted)]">
                <Icon name="mail" size={20} />
              </span>
              <div className="mt-4 text-[15px]">{listed.length === 0 ? folderLabel + " is clear" : "Select a message"}</div>
              <p className="mt-1 max-w-xs text-[13px] leading-relaxed text-[var(--muted)]">
                {listed.length === 0
                  ? "Write to another wallet address at @useroot.sh."
                  : "Open a message from the list."}
              </p>
              {listed.length === 0 && (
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
      {tourOpen ? (
        <MailTour
          step={tourStep}
          onBack={() => setTourStep((value) => Math.max(0, value - 1))}
          onNext={nextTour}
          onSkip={endTour}
        />
      ) : (
        <button
          type="button"
          onClick={() => {
            setTourStep(0);
            setTourOpen(true);
          }}
          className="fixed bottom-5 right-5 z-40 h-10 rounded-full border border-[var(--stroke)] bg-[var(--panel)] px-4 text-[13px] text-[var(--ink)] shadow-lg hover:bg-[var(--hover)]"
        >
          Tour
        </button>
      )}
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
      <div data-mail="reader" className="flex items-start gap-3 border-b border-[var(--stroke-soft)] px-4 py-4 md:px-6">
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

function Compose({ to, subject, text, busy, locked, onTo, onSubject, onText, onSend, onClose }) {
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
        <Field label="To" value={to} onChange={onTo} placeholder="name@gmail.com" readOnly={locked} mark="compose" />
        <Field label="Subject" value={subject} onChange={onSubject} placeholder="Subject" readOnly={locked} />
        <label className="flex min-h-0 flex-1 flex-col">
          <span className="mb-1.5 text-[11px] text-[var(--faint)]">Message</span>
          <textarea
            value={text}
            readOnly={locked}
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

function Field({ label, value, onChange, placeholder, readOnly, mark }) {
  return (
    <label className="block" data-mail={mark || undefined}>
      <span className="mb-1.5 block text-[11px] text-[var(--faint)]">{label}</span>
      <input
        value={value}
        readOnly={readOnly}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className="h-10 w-full rounded-xl border border-[var(--stroke)] bg-[var(--input)] px-3 text-[14px] outline-none"
      />
    </label>
  );
}

function Connect({ tab, mailbox, client, keys, freshKey, busy, copied, password, setupText, onTab, onClose, onCopy, onApple, onMint, onRevoke }) {
  const origin = typeof window !== "undefined" ? window.location.origin : "https://chat.useroot.sh";
  const sample = [
    "curl " + origin + "/mail/v1/send \\",
    '  -H "Authorization: Bearer ' + (freshKey || "YOUR_KEY") + '" \\',
    '  -H "Content-Type: application/json" \\',
    '  -d \'{"to":"name@gmail.com","subject":"Hello","text":"Hi"}\'',
  ].join("\n");
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center gap-2 border-b border-[var(--stroke-soft)] px-4 py-3 md:px-5">
        <button
          type="button"
          onClick={onClose}
          className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--muted)] hover:bg-[var(--hover)] md:hidden"
          aria-label="Back"
        >
          <Icon name="chevron" size={16} className="rotate-90" />
        </button>
        <div className="text-[15px]">{tab === "api" ? "Email API" : "Mail apps"}</div>
        <div className="ml-auto flex gap-1">
          <button
            type="button"
            onClick={() => onTab("apps")}
            className={`h-8 rounded-lg px-2.5 text-[12px] ${tab === "apps" ? "bg-[var(--sidebar-sel)] text-[var(--ink)]" : "text-[var(--muted)]"}`}
          >
            Apps
          </button>
          <button
            type="button"
            onClick={() => onTab("api")}
            className={`h-8 rounded-lg px-2.5 text-[12px] ${tab === "api" ? "bg-[var(--sidebar-sel)] text-[var(--ink)]" : "text-[var(--muted)]"}`}
          >
            API
          </button>
        </div>
      </div>
      <div className="scroll-thin min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4 md:px-5">
        <section data-mail="apps" className="rounded-2xl border border-[var(--stroke-soft)] p-4">
          <div className="text-[13px]">IMAP and SMTP</div>
          <p className="mt-1 text-[12.5px] leading-relaxed text-[var(--muted)]">
            {client?.host || "Host"} · IMAP {client?.imap || 993} SSL · SMTP {client?.submit || 587} STARTTLS. Username is {shortBox(mailbox)}.
            The app asks once to trust this server's certificate.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={onApple} className="h-9 rounded-lg bg-[var(--accent)] px-3 text-[12.5px] text-[var(--bg)]">
              Add to Apple Mail
            </button>
            <button
              type="button"
              onClick={() => onCopy(setupText, "setup")}
              className="h-9 rounded-lg border border-[var(--stroke)] px-3 text-[12.5px] text-[var(--ink)] hover:bg-[var(--hover)]"
            >
              {copied === "setup" ? "Setup copied" : "Copy setup"}
            </button>
            <button
              type="button"
              onClick={() => onCopy(password, "password")}
              className="h-9 rounded-lg border border-[var(--stroke)] px-3 text-[12.5px] text-[var(--ink)] hover:bg-[var(--hover)]"
            >
              {copied === "password" ? "Password copied" : freshKey ? "Copy API key" : "Copy password"}
            </button>
          </div>
          <p className="mt-3 text-[11.5px] leading-relaxed text-[var(--faint)]">
            {freshKey
              ? "This password is your new API key. It works for 31 days."
              : "This password is your current sign-in. Generate an API key if you want one that lasts 31 days."}
          </p>
        </section>
        <section data-mail="api" className="rounded-2xl border border-[var(--stroke-soft)] p-4">
          <div className="flex items-center justify-between gap-3">
            <div className="text-[13px]">Email API</div>
            <button
              type="button"
              disabled={Boolean(busy)}
              onClick={onMint}
              className="h-9 rounded-lg bg-[var(--accent)] px-3 text-[12.5px] text-[var(--bg)] disabled:opacity-50"
            >
              {busy === "Creating key" ? "Creating…" : "Generate key"}
            </button>
          </div>
          <p className="mt-1 text-[12.5px] leading-relaxed text-[var(--muted)]">
            A key can list, read, and send mail for 31 days. It is shown once. Making a key needs the wallet sign-in, not another key.
          </p>
          {freshKey && (
            <button
              type="button"
              onClick={() => onCopy(freshKey, "fresh")}
              className="mt-3 w-full break-all rounded-xl border border-[var(--stroke)] bg-[var(--input)] px-3 py-2 text-left text-[12px] text-[var(--ink)]"
            >
              {copied === "fresh" ? "Copied" : freshKey}
            </button>
          )}
          <pre className="mt-3 overflow-x-auto whitespace-pre-wrap rounded-xl bg-[var(--input)] px-3 py-2.5 font-mono text-[11.5px] leading-relaxed text-[var(--muted)]">
            {sample}
          </pre>
          <div className="mt-3 space-y-2">
            {keys.length === 0 && <div className="text-[12.5px] text-[var(--faint)]">No keys yet.</div>}
            {keys.map((item) => (
              <div key={item.id} className="flex items-center gap-3 text-[12.5px]">
                <span className="text-[var(--ink)]">{item.prefix}…</span>
                <span className="text-[var(--faint)]">
                  {item.expired ? "Expired" : "Until " + when(item.expiresUtc, true)}
                </span>
                <button type="button" onClick={() => onRevoke(item.id)} className="ml-auto text-[var(--muted)] hover:text-[var(--ink)]">
                  Revoke
                </button>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
