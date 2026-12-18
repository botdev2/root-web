import { useEffect, useState } from "react";
import { useIdentity } from "../Identity.jsx";
import { readOpsSession } from "../opsApi.js";
import { readAccountLog, wipeAccountData } from "../accountData.js";
import { Card, Ghost, Primary, Row, Section } from "./ui.jsx";

function when(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toISOString().replace("T", " ").slice(0, 19) + " UTC";
}

export default function DataPrivacyPanel({ notice }) {
  const { address, isConnected, openLogin, signMessageAsync } = useIdentity();
  const [log, setLog] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [openId, setOpenId] = useState("");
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
            <>
              <Row label={address} value={log?.at ? "Read " + when(log.at) : "Reading the live stores"}>
                <Ghost onClick={load}>{busy === "load" ? "Reading" : "Refresh"}</Ghost>
              </Row>
              {error && <Row label="Could not finish" value={error} />}
              {(log?.hosts || []).map((host) =>
                host.error ? <Row key={host.host} label={host.host} value={host.error} /> : null,
              )}
            </>
          )}
        </Card>
      </Section>

      {log?.stores?.length ? (
        <Section title="What is stored, and when it drops on its own">
          <Card>
            {log.stores.map((store) => {
              const id = store.host + ":" + store.id;
              const open = openId === id;
              return (
                <div key={id} className="border-b border-[var(--stroke-soft)] last:border-b-0">
                  <button
                    type="button"
                    onClick={() => setOpenId(open ? "" : id)}
                    className="flex w-full items-start justify-between gap-3 px-4 py-3 text-left"
                  >
                    <div>
                      <div className="text-[13px]">
                        {store.host} · {store.label}
                      </div>
                      <div className="mt-0.5 text-[11px] text-[var(--muted)]">{store.kept}</div>
                      <div className="mt-1 text-[11px] text-[var(--faint)]">
                        {store.count} kept
                        {store.oldest ? " · oldest " + when(store.oldest) : ""}
                        {store.newest ? " · newest " + when(store.newest) : ""}
                      </div>
                      <div className="mt-1 text-[11px] text-[var(--muted)]">{store.naturalWipe}</div>
                    </div>
                    <span className="shrink-0 text-[11px] text-[var(--faint)]">{open ? "Hide" : "Show"}</span>
                  </button>
                  {open && (
                    <div className="px-4 pb-3">
                      {(store.items || []).length === 0 ? (
                        <div className="text-[11px] text-[var(--faint)]">Nothing stored in this place right now.</div>
                      ) : (
                        (store.items || []).map((item) => (
                          <div key={item.id} className="border-t border-[var(--stroke-soft)] py-2">
                            <div className="text-[12px]">{item.title}</div>
                            <div className="text-[11px] text-[var(--muted)]">
                              {item.detail}
                              {item.at ? " · " + when(item.at) : ""}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </Card>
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
