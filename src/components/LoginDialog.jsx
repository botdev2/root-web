import { useState } from "react";
import { shortenAddress } from "../web3/config.js";

export default function LoginDialog({
  keyAddress,
  storedKey,
  walletConnected,
  walletAddress,
  onClose,
  onCreate,
  onImport,
  onUnlock,
  onCopyKey,
  onClearKey,
  onConnectWallet,
  onUseWallet,
}) {
  const locked = Boolean(storedKey?.locked && !keyAddress);
  const [tab, setTab] = useState(keyAddress || storedKey ? "key" : "wallet");
  const [secret, setSecret] = useState("");
  const [passphrase, setPassphrase] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState("");
  const [busy, setBusy] = useState(false);
  const [revealed, setRevealed] = useState("");

  const copy = async (label, value) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopied(label);
      if (label === "key") setRevealed("");
    } catch {
      if (label === "key") setRevealed(value);
      setCopied("");
    }
  };

  const run = async (work) => {
    setError("");
    setBusy(true);
    try {
      await work();
      setSecret("");
      setPassphrase("");
      setConfirm("");
      setRevealed("");
    } catch (loadError) {
      setError(loadError.message || "That key could not be used.");
    } finally {
      setBusy(false);
    }
  };

  const needConfirm = () => {
    if (passphrase !== confirm) throw new Error("The passphrases do not match.");
  };

  return (
    <div className="gate-veil absolute inset-0 z-[70] flex items-center justify-center px-4" onClick={onClose}>
      <div className="gate-card fade-up w-[min(480px,96vw)] p-6 md:p-7" onClick={(event) => event.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-[11px] uppercase tracking-[0.16em] text-[var(--faint)]">Account</div>
            <h2 className="mt-2 text-[28px] leading-none tracking-[-0.03em]">Log in</h2>
          </div>
          <button type="button" onClick={onClose} className="text-[12px] text-[var(--faint)] hover:text-[var(--ink)]">
            Close
          </button>
        </div>
        <div className="mt-5 grid grid-cols-2 gap-1 rounded-xl border border-[var(--stroke)] p-1">
          <button
            type="button"
            onClick={() => setTab("wallet")}
            className={`h-9 rounded-lg text-[13px] ${tab === "wallet" ? "bg-[var(--accent)] text-[var(--bg)]" : "text-[var(--muted)] hover:text-[var(--ink)]"}`}
          >
            Decentralized user
          </button>
          <button
            type="button"
            onClick={() => setTab("key")}
            className={`h-9 rounded-lg text-[13px] ${tab === "key" ? "bg-[var(--accent)] text-[var(--bg)]" : "text-[var(--muted)] hover:text-[var(--ink)]"}`}
          >
            Key
          </button>
        </div>

        {tab === "wallet" ? (
          <div className="mt-5">
            <p className="text-[13.5px] leading-6 text-[var(--muted)]">
              An Ethereum wallet is the account. One signature signs you into Hamrin and Ops. No email and no password.
            </p>
            {walletConnected && walletAddress ? (
              <p className="mt-3 text-[13px] text-[var(--ink)]">Wallet connected · {shortenAddress(walletAddress)}</p>
            ) : null}
            {keyAddress ? (
              <p className="mt-3 text-[12.5px] leading-5 text-[var(--muted)]">
                A browser key is signed in. Use the wallet when you want that address instead.
              </p>
            ) : null}
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              {keyAddress && walletConnected ? (
                <button type="button" onClick={onUseWallet} className="h-9 rounded-lg border border-[var(--stroke)] px-3 text-[12.5px] hover:bg-[var(--hover)]">
                  Use this wallet
                </button>
              ) : null}
              <button type="button" onClick={onConnectWallet} className="h-9 rounded-lg bg-[var(--accent)] px-3.5 text-[12.5px] text-[var(--bg)]">
                {walletConnected ? "Wallet settings" : "Connect wallet"}
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-5">
            <p className="text-[13.5px] leading-6 text-[var(--muted)]">
              A secp256k1 key is encrypted in this browser with a passphrase and becomes an Ethereum address. Hamrin and Ops accept its signature the same way they accept a wallet. Copy the key if you want it on another device. Root never stores it.
            </p>
            {keyAddress ? (
              <div className="mt-4 rounded-xl border border-[var(--stroke)] p-3">
                <div className="text-[11px] uppercase tracking-wide text-[var(--faint)]">Signed in</div>
                <div className="mt-1 break-all font-mono text-[12.5px] text-[var(--ink)]">{keyAddress}</div>
                <p className="mt-3 text-[12.5px] leading-5 text-[var(--muted)]">The private key stays off the screen until you copy it.</p>
                {revealed ? <div className="mt-2 break-all font-mono text-[11.5px] text-[var(--muted)]">{revealed}</div> : null}
                <div className="mt-3 flex flex-wrap gap-2">
                  <button type="button" onClick={() => copy("address", keyAddress)} className="h-8 rounded-lg border border-[var(--stroke)] px-2.5 text-[12px] hover:bg-[var(--hover)]">
                    {copied === "address" ? "Copied" : "Copy address"}
                  </button>
                  <button type="button" onClick={() => copy("key", onCopyKey?.())} className="h-8 rounded-lg border border-[var(--stroke)] px-2.5 text-[12px] hover:bg-[var(--hover)]">
                    {copied === "key" ? "Copied" : "Copy key"}
                  </button>
                  <button type="button" onClick={onClearKey} className="h-8 rounded-lg border border-[var(--stroke)] px-2.5 text-[12px] hover:bg-[var(--hover)]">
                    Sign out
                  </button>
                </div>
              </div>
            ) : locked ? (
              <div className="mt-4">
                <p className="text-[13px] leading-6 text-[var(--muted)]">
                  {storedKey?.legacy
                    ? "This browser still holds an older key. Set a passphrase to encrypt it before it can sign in."
                    : "A browser key is locked on this device. Enter the passphrase to use it."}
                </p>
                <div className="mt-3 break-all font-mono text-[12.5px] text-[var(--ink)]">{storedKey.address}</div>
                <label className="mt-4 block text-[12px] text-[var(--muted)]">
                  Passphrase
                  <input
                    type="password"
                    value={passphrase}
                    onChange={(event) => setPassphrase(event.target.value)}
                    autoComplete="current-password"
                    className="mt-1.5 h-10 w-full rounded-lg border border-[var(--stroke)] bg-[var(--input)] px-3 text-[13px] outline-none"
                  />
                </label>
                {storedKey?.legacy ? (
                  <label className="mt-3 block text-[12px] text-[var(--muted)]">
                    Confirm passphrase
                    <input
                      type="password"
                      value={confirm}
                      onChange={(event) => setConfirm(event.target.value)}
                      autoComplete="new-password"
                      className="mt-1.5 h-10 w-full rounded-lg border border-[var(--stroke)] bg-[var(--input)] px-3 text-[13px] outline-none"
                    />
                  </label>
                ) : null}
                {error ? <p className="mt-2 text-[12.5px] text-[var(--rose)]">{error}</p> : null}
                <div className="mt-3 flex flex-wrap justify-end gap-2">
                  <button type="button" onClick={onClearKey} className="h-9 rounded-lg border border-[var(--stroke)] px-3 text-[12.5px] hover:bg-[var(--hover)]">
                    Remove key
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      run(async () => {
                        if (storedKey?.legacy) needConfirm();
                        await onUnlock(passphrase);
                      })
                    }
                    className="h-9 rounded-lg bg-[var(--accent)] px-3.5 text-[12.5px] text-[var(--bg)]"
                  >
                    {busy ? "Working…" : storedKey?.legacy ? "Encrypt and unlock" : "Unlock"}
                  </button>
                </div>
              </div>
            ) : (
              <>
                <label className="mt-4 block text-[12px] text-[var(--muted)]">
                  Passphrase
                  <input
                    type="password"
                    value={passphrase}
                    onChange={(event) => setPassphrase(event.target.value)}
                    autoComplete="new-password"
                    className="mt-1.5 h-10 w-full rounded-lg border border-[var(--stroke)] bg-[var(--input)] px-3 text-[13px] outline-none"
                  />
                </label>
                <label className="mt-3 block text-[12px] text-[var(--muted)]">
                  Confirm passphrase
                  <input
                    type="password"
                    value={confirm}
                    onChange={(event) => setConfirm(event.target.value)}
                    autoComplete="new-password"
                    className="mt-1.5 h-10 w-full rounded-lg border border-[var(--stroke)] bg-[var(--input)] px-3 text-[13px] outline-none"
                  />
                </label>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      needConfirm();
                      await onCreate(passphrase);
                    })
                  }
                  className="mt-4 h-10 w-full rounded-lg bg-[var(--accent)] text-[13px] text-[var(--bg)]"
                >
                  {busy ? "Working…" : "Create a key"}
                </button>
                <label className="mt-4 block text-[12px] text-[var(--muted)]">
                  Or import a private key
                  <textarea
                    value={secret}
                    onChange={(event) => setSecret(event.target.value)}
                    placeholder="0x… 64 hex characters"
                    rows={3}
                    className="mt-1.5 w-full resize-none rounded-lg border border-[var(--stroke)] bg-[var(--input)] px-3 py-2 font-mono text-[12px] outline-none"
                  />
                </label>
                {error ? <p className="mt-2 text-[12.5px] text-[var(--rose)]">{error}</p> : null}
                <div className="mt-3 flex justify-end">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      run(async () => {
                        needConfirm();
                        await onImport(secret, passphrase);
                      })
                    }
                    className="h-9 rounded-lg border border-[var(--stroke)] px-3 text-[12.5px] hover:bg-[var(--hover)]"
                  >
                    Import key
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
