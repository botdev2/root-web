import { useEffect, useMemo, useState } from "react";
import { useIdentity } from "../Identity.jsx";
import { readOpsSession } from "../opsApi.js";
import { readAccountLog, wipeAccountData } from "../accountData.js";
import { Card, Ghost, Primary, Row, Section } from "./ui.jsx";

const PAGE = 8;
const HOSTS = ["Hamrin", "Ops", "Mail", "Browser"];

const LEVELS = {
  soon: { label: "Drops on its own", color: "var(--green)", hint: "A clock or short expiry clears this." },
  capped: { label: "Drops at the cap", color: "var(--amber)", hint: "Oldest rows fall off when the cap is hit." },
  stale: { label: "Expired, still kept", color: "color-mix(in srgb, var(--amber) 55%, var(--rose))", hint: "Past expiry, still on disk until wipe." },
  held: { label: "Stays until wipe", color: "var(--rose)", hint: "No calendar wipe. Only this wipe removes it." },
};

const FILTERS = [
  { id: "all", label: "All stores" },
  { id: "kept", label: "Has data" },
  { id: "soon", label: "Drops on its own" },
  { id: "capped", label: "Drops at the cap" },
  { id: "stale", label: "Expired, still kept" },
  { id: "held", label: "Stays until wipe" },
];

function when(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toISOString().replace("T", " ").slice(0, 16) + " UTC";
}

function sizeLabel(bytes) {
  const n = Math.max(0, Number(bytes) || 0);
  if (n < 1024) return n + " B";
  if (n < 1024 * 1024) return (n / 1024).toFixed(n < 10 * 1024 ? 1 : 0) + " KB";
  return (n / (1024 * 1024)).toFixed(1) + " MB";
}

function estimateBytes(store) {
  if (Number.isFinite(store.bytes)) return store.bytes;
  return (store.items || []).reduce((sum, item) => sum + String(item.title || "").length + String(item.detail || "").length + 48, 0);
}

function storeWeight(store) {
  const bytes = estimateBytes(store);
  if (bytes > 0) return bytes;
  return store.count ? store.count : 0;
}

function sessionSplit(store) {
  if (store.id !== "sessions") return "";
  const items = store.items || [];
  if (!items.length) return "";
  const expired = items.filter((item) => /expired/i.test(item.title || "")).length;
  return items.length - expired + " live, " + expired + " expired";
}

function retentionOf(store) {
  const items = store.items || [];
  if (store.id === "memory") return "soon";
  if (store.id === "conversations") return "capped";
  if (store.id === "keys") return items.some((item) => /expired/i.test(item.detail || "")) ? "stale" : "soon";
  if (store.id === "sessions") {
    const expired = items.filter((item) => /expired/i.test(item.title || "")).length;
    if (expired) return "stale";
    return "soon";
  }
  return "held";
}

function pretty(text) {
  return String(text || "")
    .replace(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z/g, (iso) => when(iso) || iso)
    .replace(/\s*·\s*/g, ", ");
}

function itemLine(item) {
  const detail = pretty(item.detail);
  const stamp = item.at ? when(item.at) : "";
  if (!stamp) return detail;
  if (detail.includes(stamp) || (item.at && detail.includes(pretty(item.at)))) return detail;
  return detail ? detail + ", " + stamp : stamp;
}

function matchesFilter(store, filter) {
  if (filter === "all") return true;
  if (filter === "kept") return (store.count || 0) > 0;
  return retentionOf(store) === filter;
}

function RetentionBar({ stores }) {
  const totals = { soon: 0, capped: 0, stale: 0, held: 0 };
  const sizes = { soon: 0, capped: 0, stale: 0, held: 0 };
  let bytes = 0;
  stores.forEach((store) => {
    const level = retentionOf(store);
    totals[level] += storeWeight(store);
    sizes[level] += estimateBytes(store);
    bytes += estimateBytes(store);
  });
  const weight = Object.values(totals).reduce((sum, value) => sum + value, 0) || 1;
  const heldShare = bytes ? Math.round((sizes.held / bytes) * 100) : 0;
  return (
    <Card className="mb-3 px-4 py-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="text-[13px]">About {sizeLabel(bytes)} kept for this address</div>
          <div className="mt-0.5 text-[11px] leading-4 text-[var(--muted)]">
            Bar width follows approximate size. {heldShare}% of that size stays until you wipe.
          </div>
        </div>
        <div className="text-[11px] text-[var(--faint)]">{stores.length} stores</div>
      </div>
      <div className="mt-3 flex h-3 overflow-hidden rounded-full bg-[var(--stroke-soft)]">
        {Object.entries(LEVELS).map(([id, level]) =>
          totals[id] ? (
            <div
              key={id}
              title={level.label + ", about " + sizeLabel(sizes[id])}
              style={{ width: (totals[id] / weight) * 100 + "%", background: level.color }}
            />
          ) : null,
        )}
      </div>
      <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        {Object.entries(LEVELS).map(([id, level]) => (
          <div key={id} className="rounded-lg border border-[var(--stroke-soft)] px-2.5 py-2">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px]" style={{ color: level.color }}>
                <span className="h-2 w-2 rounded-full" style={{ background: level.color }} />
                {level.label}
              </span>
              <span className="text-[11px] text-[var(--muted)]">{sizeLabel(sizes[id])}</span>
            </div>
            <div className="mt-1 text-[10px] leading-4 text-[var(--faint)]">{level.hint}</div>
          </div>
        ))}
      </div>
    </Card>
  );
}

function StoreCard({ store }) {
  const [page, setPage] = useState(0);
  const items = store.items || [];
  const pages = Math.max(1, Math.ceil(items.length / PAGE));
  const current = Math.min(page, pages - 1);
  const slice = items.slice(current * PAGE, current * PAGE + PAGE);
  const level = LEVELS[retentionOf(store)];
  const bytes = estimateBytes(store);
  const split = sessionSplit(store);
  const oldest = when(store.oldest);
  const newest = when(store.newest);

  useEffect(() => {
    setPage(0);
  }, [store.id, store.host, items.length]);

  return (
    <Card className="flex min-h-0 flex-col overflow-hidden">
      <div className="h-1" style={{ background: level.color }} />
      <div className="border-b border-[var(--stroke-soft)] px-3 py-2.5">
        <div className="flex items-start justify-between gap-2">
          <div className="text-[13px]">{store.label}</div>
          <div className="shrink-0 text-right text-[12px] text-[var(--muted)]">
            <div>{store.count} kept</div>
            <div className="text-[11px] text-[var(--faint)]">about {sizeLabel(bytes)}</div>
          </div>
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-2">
          <span className="rounded-full px-2 py-0.5 text-[10px]" style={{ color: level.color, background: "color-mix(in srgb, " + level.color + " 16%, transparent)" }}>
            {level.label}
          </span>
          {split ? <span className="text-[11px] text-[var(--faint)]">{split}</span> : null}
        </div>
        {oldest || newest ? (
          <div className="mt-1.5 space-y-0.5 text-[11px] leading-4 text-[var(--faint)]">
            {oldest ? <div>Oldest {oldest}</div> : null}
            {newest ? <div>Newest {newest}</div> : null}
          </div>
        ) : null}
        <div className="mt-1.5 text-[11px] leading-4 text-[var(--muted)]">{pretty(store.naturalWipe)}</div>
      </div>
      <div className="min-h-0 flex-1 px-3 py-1">
        {slice.length === 0 ? (
          <div className="py-2 text-[11px] text-[var(--faint)]">Nothing stored here right now.</div>
        ) : (
          slice.map((item) => (
            <div key={item.id} className="border-b border-[var(--stroke-soft)] py-1.5 last:border-b-0">
              <div className="truncate text-[12px]">{pretty(item.title)}</div>
              <div className="truncate text-[11px] text-[var(--muted)]">{itemLine(item)}</div>
            </div>
          ))
        )}
      </div>
      {pages > 1 ? (
        <div className="flex items-center justify-between border-t border-[var(--stroke-soft)] px-3 py-2">
          <div className="text-[11px] text-[var(--faint)]">
            {current * PAGE + 1} to {Math.min(items.length, (current + 1) * PAGE)} of {items.length}
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={current === 0}
              onClick={() => setPage(current - 1)}
              className="flex h-7 min-w-7 items-center justify-center rounded-lg border border-[var(--stroke)] px-2 text-[12px] text-[var(--muted)] hover:bg-[var(--hover)] disabled:opacity-35"
              aria-label="Previous page"
            >
              ‹
            </button>
            <span className="min-w-10 text-center text-[11px] text-[var(--muted)]">
              {current + 1}/{pages}
            </span>
            <button
              type="button"
              disabled={current >= pages - 1}
              onClick={() => setPage(current + 1)}
              className="flex h-7 min-w-7 items-center justify-center rounded-lg border border-[var(--stroke)] px-2 text-[12px] text-[var(--muted)] hover:bg-[var(--hover)] disabled:opacity-35"
              aria-label="Next page"
            >
              ›
            </button>
          </div>
        </div>
      ) : null}
    </Card>
  );
}

export default function DataPrivacyPanel({ notice }) {
  const { address, isConnected, openLogin, signMessageAsync } = useIdentity();
  const [log, setLog] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [filter, setFilter] = useState("all");
  const signedIn = Boolean(address && readOpsSession(address));
  const stores = useMemo(() => log?.stores || [], [log]);
  const visible = useMemo(() => stores.filter((store) => matchesFilter(store, filter)), [stores, filter]);
  const grouped = useMemo(() => {
    const known = HOSTS.map((host) => ({ host, stores: visible.filter((store) => store.host === host) })).filter((group) => group.stores.length);
    const extra = visible.filter((store) => !HOSTS.includes(store.host));
    return extra.length ? [...known, { host: "Other", stores: extra }] : known;
  }, [visible]);

  const load = async () => {
    if (!address) return;
    setBusy("load");
    setError("");
    try {
      setLog(await readAccountLog(address, signMessageAsync));
    } catch (next) {
      setLog(null);
      setError(next.message || "The data log could not be read.");
    } finally {
      setBusy("");
    }
  };

  useEffect(() => {
    if (signedIn) load();
    else {
      setLog(null);
      setError("");
    }
  }, [address, signedIn]);

  const wipe = async () => {
    if (!address) return;
    const typed = window.prompt("This deletes chats, notes, mail, Hub repos, sites, sessions, and this browser's /root data for " + address + ". Type WIPE to continue.");
    if (typed !== "WIPE") return;
    setBusy("wipe");
    setError("");
    try {
      await wipeAccountData(address, signMessageAsync);
      notice?.("All stored data for this address was wiped.");
      window.location.reload();
    } catch (next) {
      setError(next.message || "The wipe did not finish.");
      setBusy("");
    }
  };

  const hostErrors = (log?.hosts || []).filter((host) => host.error);

  return (
    <>
      <Section title="Data kept for this address">
        <Card>
          {!isConnected || !address ? (
            <Row label="Wallet" value="Connect and sign in to see the log for that address.">
              <Ghost onClick={openLogin}>Log in</Ghost>
            </Row>
          ) : !signedIn ? (
            <Row label="Ops session" value="Sign in on the Ops tab so the servers can prove this address.">
              <Ghost onClick={openLogin}>Log in</Ghost>
            </Row>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <div className="min-w-0">
                <div className="truncate text-[13px]">{address}</div>
                <div className="mt-0.5 text-[11px] text-[var(--muted)]">
                  {log?.at ? "Read " + when(log.at) : "Reading the live stores"}
                  {stores.length ? ", " + stores.length + " stores" : ""}
                </div>
                {error ? <div className="mt-1 text-[11px] text-[var(--muted)]">{error}</div> : null}
                {hostErrors.map((host) => (
                  <div key={host.host} className="mt-1 text-[11px] text-[var(--muted)]">
                    {host.host}: {host.error}
                  </div>
                ))}
              </div>
              <div className="flex shrink-0 gap-2">
                <Ghost onClick={load}>{busy === "load" ? "Reading" : "Refresh"}</Ghost>
                <Primary onClick={wipe}>{busy === "wipe" ? "Wiping" : "Wipe"}</Primary>
              </div>
            </div>
          )}
        </Card>
      </Section>

      {stores.length ? (
        <Section title="What is stored, and when it drops on its own">
          <RetentionBar stores={stores} />
          <div className="mb-3 flex flex-wrap gap-1">
            {FILTERS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setFilter(item.id)}
                className={`h-8 rounded-lg px-2.5 text-[11px] ${
                  filter === item.id ? "bg-[var(--sidebar-sel)] text-[var(--ink)]" : "text-[var(--muted)] hover:bg-[var(--hover)]"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
          {grouped.length ? (
            grouped.map((group) => (
              <div key={group.host} className="mb-4">
                <div className="mb-2 text-[12px] text-[var(--faint)]">{group.host}</div>
                <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                  {group.stores.map((store) => (
                    <StoreCard key={store.host + ":" + store.id} store={store} />
                  ))}
                </div>
              </div>
            ))
          ) : (
            <Card className="px-4 py-3 text-[12px] text-[var(--muted)]">No stores match this filter.</Card>
          )}
        </Section>
      ) : null}

      {signedIn && (
        <Section title="Wipe">
          <Card>
            <Row
              label="Wipe all data for this address"
              value="Deletes Hamrin chats, notes, credits, and quests; Ops sessions, authenticator, repos, sites, and order rows; the mailbox; and this browser's /root keys. $PALM on Ethereum stays. A registered domain may still exist at the registrar."
            >
              <Primary onClick={wipe}>{busy === "wipe" ? "Wiping" : "Wipe"}</Primary>
            </Row>
          </Card>
        </Section>
      )}
    </>
  );
}
