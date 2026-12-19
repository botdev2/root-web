import { useEffect, useState } from "react";
import { useIdentity } from "../Identity.jsx";
import { readOpsSession } from "../opsApi.js";
import { readAccountLog, wipeAccountData } from "../accountData.js";
import { Card, Ghost, Primary, Row, Section } from "./ui.jsx";

function when(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toISOString().replace("T", " ").slice(0, 16) + " UTC";
}

export default function DataPrivacyPanel({ notice }) {
  const { address, isConnected, openLogin, signMessageAsync } = useIdentity();
  const [log, setLog] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const signedIn = Boolean(address && readOpsSession(address));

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
                  {log?.stores?.length ? " · " + log.stores.length + " stores" : ""}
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

      {log?.stores?.length ? (
        <Section title="What is stored, and when it drops on its own">
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
            {log.stores.map((store) => (
              <Card key={store.host + ":" + store.id} className="flex min-h-0 flex-col">
                <div className="border-b border-[var(--stroke-soft)] px-3 py-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="text-[13px]">
                      {store.host} · {store.label}
                    </div>
                    <div className="shrink-0 text-[12px] text-[var(--muted)]">{store.count} kept</div>
                  </div>
                  <div className="mt-1 text-[11px] leading-4 text-[var(--faint)]">
                    {store.oldest ? "oldest " + when(store.oldest) : "no oldest"}
                    {" · "}
                    {store.newest ? "newest " + when(store.newest) : "no newest"}
                  </div>
                  <div className="mt-1 text-[11px] leading-4 text-[var(--muted)]">{store.naturalWipe}</div>
                </div>
                <div className="min-h-0 flex-1 px-3 py-2">
                  {(store.items || []).length === 0 ? (
                    <div className="text-[11px] text-[var(--faint)]">Nothing stored here right now.</div>
                  ) : (
                    (store.items || []).map((item) => (
                      <div key={item.id} className="border-b border-[var(--stroke-soft)] py-1.5 last:border-b-0">
                        <div className="truncate text-[12px]">{item.title}</div>
                        <div className="truncate text-[11px] text-[var(--muted)]">
                          {item.detail}
                          {item.at ? " · " + when(item.at) : ""}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </Card>
            ))}
          </div>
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
