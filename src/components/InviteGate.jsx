import { useState } from "react";
import {
  clearInviteCode,
  fetchReferralAccess,
  readInviteCode,
  redeemReferral,
  rememberInviteGrant,
} from "../referrals.js";

export default function InviteGate({ address, onDone, onWalkthrough }) {
  const [code, setCode] = useState(readInviteCode);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  async function useCode() {
    const value = code.trim();
    if (!value) {
      setError("Paste a referral code or invite link.");
      return;
    }
    setBusy("code");
    setError("");
    try {
      const result = await redeemReferral(address, value);
      if (result?.allowed) {
        rememberInviteGrant(address);
        clearInviteCode();
        onDone(true);
        return;
      }
      setError("That referral did not open access.");
    } catch (loadError) {
      setError(loadError.message || "The invite service is not reachable.");
    } finally {
      setBusy("");
    }
  }

  async function checkPalm() {
    setBusy("palm");
    setError("");
    try {
      const access = await fetchReferralAccess(address);
      if (access?.reason === "palm" || access?.eligibleToInvite) {
        rememberInviteGrant(address);
        onDone(true);
        return;
      }
      const staked = access?.palm?.staked || "0";
      const balance = access?.palm?.balance || "0";
      setError("This wallet has " + balance + " $PALM in the wallet and " + staked + " staked. Either one needs to be at least 10,000.");
    } catch (loadError) {
      setError(loadError.message || "Could not read $PALM on Ethereum.");
    } finally {
      setBusy("");
    }
  }

  return (
    <div className="gate-veil absolute inset-0 z-[60] flex items-center justify-center px-4" onClick={() => onDone(false)}>
      <div className="gate-card fade-up grid w-[min(560px,96vw)] items-end gap-2 p-5 sm:grid-cols-[168px_1fr] sm:p-6" onClick={(event) => event.stopPropagation()}>
        <img src="/invite-host.png" alt="" className="mx-auto h-44 w-auto object-contain sm:h-52" style={{ mixBlendMode: "screen" }} />
        <div className="min-w-0">
          <div className="text-[11px] uppercase tracking-[0.16em] text-[var(--faint)]">Invite only</div>
          <h2 className="mt-2 text-[26px] leading-none tracking-[-0.03em]">Referral, or 10,000 $PALM.</h2>
          <input
            value={code}
            placeholder="Referral code"
            onChange={(event) => setCode(event.target.value)}
            className="mt-4 h-11 w-full rounded-lg border border-[var(--stroke)] bg-[var(--input)] px-3 text-[14px] outline-none"
          />
          {error ? <p className="mt-3 text-[12.5px] leading-5 text-[var(--rose)]">{error}</p> : null}
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onWalkthrough?.()}
              className="h-9 rounded-lg border border-[var(--stroke)] px-3 text-[12.5px] hover:bg-[var(--hover)]"
            >
              Take a Walkthrough
            </button>
            <button type="button" disabled={!!busy} onClick={checkPalm} className="h-9 rounded-lg border border-[var(--stroke)] px-3 text-[12.5px] hover:bg-[var(--hover)] disabled:opacity-60">
              {busy === "palm" ? "Checking…" : "Check $PALM"}
            </button>
            <button type="button" disabled={!!busy} onClick={useCode} className="h-9 rounded-lg bg-[var(--accent)] px-3.5 text-[12.5px] text-[var(--bg)] disabled:opacity-60">
              {busy === "code" ? "Checking…" : "Use referral"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
