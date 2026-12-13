import { useEffect, useState } from "react";
import { Card, Ghost, Primary } from "../ui.jsx";
import { readCredits } from "../../glmChat.js";
import {
  clearInviteCode,
  createReferralLink,
  fetchReferralAccess,
  flattenGenerations,
  INVITE_MIN_PALM,
  readInviteCode,
  redeemReferral,
  rememberInviteGrant,
} from "../../referrals.js";

const GENERATIONS = ["1st gen", "2nd gen", "3rd gen"];

export default function ReferralsPanel({ address, notice }) {
  const [snapshot, setSnapshot] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [code, setCode] = useState(readInviteCode);
  const [copied, setCopied] = useState(false);
  const [credit, setCredit] = useState(null);

  useEffect(() => {
    if (!address) {
      setCredit(null);
      return undefined;
    }
    let cancel = false;
    readCredits(address)
      .then((next) => {
        if (!cancel) setCredit(next);
      })
      .catch(() => {});
    return () => {
      cancel = true;
    };
  }, [address]);

  async function load(wallet) {
    setLoading(true);
    setError("");
    try {
      let access = await fetchReferralAccess(wallet);
      if (access?.eligibleToInvite && !access.link) {
        access = await createReferralLink(wallet);
      }
      setSnapshot(access);
    } catch (loadError) {
      setError(loadError.message || "Could not load the referral map.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!address) {
      setSnapshot(null);
      setError("");
      return undefined;
    }
    load(address).catch(() => {});
  }, [address]);

  const counts = snapshot?.counts || { gen1: 0, gen2: 0, gen3: 0 };
  const countValues = [counts.gen1 || 0, counts.gen2 || 0, counts.gen3 || 0];
  const generations = flattenGenerations(snapshot?.root);
  const link = snapshot?.link || "";
  const held = numberOr(snapshot?.progress?.held, snapshot?.palm?.balance, credit?.held);
  const staked = numberOr(snapshot?.progress?.staked, snapshot?.palm?.staked, credit?.staked);
  const toward = Math.max(held, staked);
  const showProgress = Boolean(address);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      notice?.("Copy the link from the box.");
    }
  }

  async function useCode() {
    if (!address) {
      setError("Log in, then paste the referral.");
      return;
    }
    setError("");
    try {
      const result = await redeemReferral(address, code);
      if (!result?.allowed) {
        setError("That referral did not open access.");
        return;
      }
      rememberInviteGrant(address);
      clearInviteCode();
      notice?.("Referral opened access.");
      setSnapshot(result);
    } catch (loadError) {
      setError(loadError.message || "That referral did not open access.");
    }
  }

  return (
    <div className="grid gap-4">
      <Card className="px-5 py-5">
        <div className="text-[12px] text-[var(--faint)]">A referral only opens access. It does not send $PALM.</div>
        <p className="mt-2 text-[14px] leading-6">
          {!address
            ? "Log in to see your link and the map."
            : snapshot?.allowed
              ? snapshot.reason === "palm"
                ? "You can run Root. This wallet has 10,000 $PALM staked or in the wallet."
                : "You can run Root." + (snapshot.invitedBy ? " Opened by " + snapshot.invitedBy + "." : " A referral opened access.")
              : "You can look through Root. Running it needs a referral, or 10,000 $PALM staked or in your wallet."}
        </p>
        {showProgress ? <InviteProgress held={held} staked={staked} exempt={snapshot?.palm?.exempt === "abe"} /> : null}
        {snapshot?.palm ? (
          <p className="mt-2 text-[12px] text-[var(--faint)]">
            Wallet {formatPalm(held)} $PALM · Staked {formatPalm(staked)} $PALM
          </p>
        ) : null}
        {loading ? <p className="mt-3 text-[13px] text-[var(--muted)]">Loading your referral map…</p> : null}
        {error ? <p className="mt-3 text-[13px] text-[var(--rose)]">{error}</p> : null}
      </Card>

      <div className="grid gap-3 sm:grid-cols-3">
        {GENERATIONS.map((label, index) => (
          <Card key={label} className="px-4 py-3 text-center">
            <div className="text-[11px] uppercase tracking-[0.14em] text-[var(--faint)]">{label}</div>
            <div className="mt-1 text-[28px] font-medium tabular-nums">{countValues[index]}</div>
          </Card>
        ))}
      </div>

      {link ? (
        <Card className="px-5 py-4">
          <div className="text-[12px] text-[var(--faint)]">Your invite link</div>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <code className="max-w-full truncate rounded-lg border border-[var(--stroke)] bg-[var(--input)] px-3 py-2 text-[13px]">{link}</code>
            <Primary onClick={copyLink}>{copied ? "Copied" : "Copy"}</Primary>
          </div>
          <p className="mt-3 text-[12px] leading-5 text-[var(--faint)]">
            {snapshot?.seats ? snapshot.seats.used + " of " + snapshot.seats.max + " places used." + (snapshot.seats.full ? " This link is full." : "") + " " : ""}
            {snapshot?.palm?.exempt === "abe"
              ? "This wallet can invite. A referral only opens access. It does not send $PALM."
              : "People who join show up here. Their invites become the 2nd and 3rd generation once they hold 10,000 $PALM too."}
          </p>
        </Card>
      ) : (
        <p className="text-[12.5px] leading-5 text-[var(--faint)]">
          Hold or stake at least {INVITE_MIN_PALM.toLocaleString()} $PALM to create an invite link. Either the wallet balance or the stake is enough.
        </p>
      )}

      {address && snapshot && !snapshot.allowed ? (
        <Card className="px-5 py-4">
          <div className="text-[12px] text-[var(--faint)]">Have a referral</div>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <input
              value={code}
              placeholder="Code or invite link"
              onChange={(event) => setCode(event.target.value)}
              className="h-10 min-w-[220px] flex-1 rounded-lg border border-[var(--stroke)] bg-[var(--input)] px-3 text-[14px] outline-none"
            />
            <Ghost onClick={useCode}>Open access</Ghost>
          </div>
        </Card>
      ) : null}

      <div>
        <div className="mb-2 text-[13px]">How they tie to you</div>
        <div className="grid gap-3 lg:grid-cols-3">
          {GENERATIONS.map((label, index) => (
            <div key={label}>
              <div className="mb-2 text-[11px] uppercase tracking-[0.14em] text-[var(--faint)]">{label}</div>
              <div className="grid gap-2">
                {generations[index].length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[var(--stroke)] px-3 py-3 text-[13px] text-[var(--faint)]">None yet</div>
                ) : (
                  generations[index].map((node) => (
                    <Card key={node.id} className="px-3 py-2">
                      <div className="text-[13px]">{node.label}</div>
                      <div className="text-[11px] text-[var(--muted)]">
                        {node.detail ? node.detail + " · " : ""}via {node.via}
                      </div>
                    </Card>
                  ))
                )}
              </div>
            </div>
          ))}
        </div>
        {snapshot && !(snapshot.root?.children || []).length ? (
          <p className="mt-3 text-[12px] leading-5 text-[var(--faint)]">
            No one has used your link yet. The map fills in as people join, then as they invite the next two generations.
          </p>
        ) : null}
      </div>

      {address ? (
        <div>
          <Ghost onClick={() => load(address)}>{loading ? "Refreshing…" : "Refresh map"}</Ghost>
        </div>
      ) : null}
    </div>
  );
}

function numberOr(...values) {
  for (const value of values) {
    const amount = Number(value);
    if (Number.isFinite(amount)) return amount;
  }
  return 0;
}

function formatPalm(value) {
  const amount = Number(value) || 0;
  return amount.toLocaleString(undefined, { maximumFractionDigits: amount >= 100 ? 0 : 2 });
}

function InviteProgress({ held, staked, exempt }) {
  const toward = Math.max(held, staked);
  const percent = Math.max(0, Math.min(100, (toward / INVITE_MIN_PALM) * 100));
  const side = held >= staked ? "wallet" : "stake";
  return (
    <div className="mt-4">
      <div className="flex items-baseline justify-between gap-3 text-[12.5px]">
        <span>
          {formatPalm(toward)} of {INVITE_MIN_PALM.toLocaleString()} $PALM
        </span>
        <span className="tabular-nums text-[var(--faint)]">{Math.round(percent)}%</span>
      </div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-[var(--hover)]">
        <div className="h-full rounded-full bg-[var(--ink)]" style={{ width: percent + "%" }} />
      </div>
      <p className="mt-2 text-[12px] leading-5 text-[var(--faint)]">
        {percent >= 100
          ? "Past the invite line. The bar uses the higher side, the " + side + "."
          : exempt
            ? "This wallet can invite now. The bar is the usual 10,000 $PALM line. It uses the higher of the wallet and the stake."
            : "Toward an invite link. The bar uses the higher side, the " + side + ". Either the wallet balance or the stake is enough."}
      </p>
    </div>
  );
}
