import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { checkVpnPath } from "../telemetryCheck.js";
import { Ghost, Primary } from "./ui.jsx";

const VpnContext = createContext(null);
const WARN_KEY = "root-web-vpn-warn";

function readWarned() {
  try {
    return sessionStorage.getItem(WARN_KEY) === "1";
  } catch {
    return false;
  }
}

function writeWarned() {
  try {
    sessionStorage.setItem(WARN_KEY, "1");
  } catch {
    /* private mode */
  }
}

export function VpnProvider({ children }) {
  const [report, setReport] = useState(null);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [warn, setWarn] = useState(false);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => {
      if (event.key === "Escape") setOpen(false);
    };
    const onPointer = (event) => {
      if (event.target.closest("[data-vpn-tracker]")) return;
      setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onPointer);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onPointer);
    };
  }, [open]);

  const run = useCallback(async () => {
    setBusy(true);
    try {
      const next = await checkVpnPath();
      setReport(next);
      if (next.status === "exposed" && !readWarned()) setWarn(true);
      if (next.status === "secure") setWarn(false);
    } catch {
      setReport({
        status: "unknown",
        label: "Unchecked",
        detail: "The VPN check did not finish.",
        lookup: null,
        leak: false,
        checkedAt: new Date().toISOString(),
      });
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    run();
    const timer = window.setInterval(run, 60000);
    const onFocus = () => run();
    window.addEventListener("focus", onFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
  }, [run]);

  const value = useMemo(
    () => ({ report, busy, open, setOpen, warn, setWarn, run }),
    [report, busy, open, warn, run],
  );

  return (
    <VpnContext.Provider value={value}>
      {children}
      {open ? <VpnPanel /> : null}
    </VpnContext.Provider>
  );
}

export function useVpn() {
  return useContext(VpnContext);
}

function toneClass(status) {
  if (status === "secure") return "text-[var(--green)]";
  if (status === "exposed") return "text-[var(--rose)]";
  return "text-[var(--amber)]";
}

export function VpnBadge({ compact = false }) {
  const vpn = useVpn();
  if (!vpn) return null;
  const status = vpn.report?.status || "unknown";
  const label = vpn.busy && !vpn.report ? "Checking" : vpn.report?.label || "Unchecked";
  return (
    <div className="relative shrink-0" data-vpn-tracker="">
      <button
        type="button"
        onClick={() => vpn.setOpen((value) => !value)}
        title={vpn.report?.detail || "Checking whether this connection is on a VPN."}
        aria-expanded={vpn.open}
        className={`flex items-center gap-1.5 rounded-lg border border-[var(--stroke)] bg-[var(--panel)] hover:bg-[var(--hover)] ${
          compact ? "h-8 px-2" : "h-9 px-2.5"
        }`}
      >
        <span
          className="h-2 w-2 rounded-full"
          style={{
            background: status === "secure" ? "var(--green)" : status === "exposed" ? "var(--rose)" : "var(--amber)",
          }}
        />
        <span className={`text-[12px] ${toneClass(status)}`}>{label}</span>
      </button>
    </div>
  );
}

function VpnPanel() {
  const vpn = useVpn();
  const report = vpn.report;
  const lookup = report?.lookup;
  return (
    <div
      data-vpn-tracker=""
      className="fixed right-3 top-[calc(env(safe-area-inset-top)+3.5rem)] z-[80] w-[min(320px,calc(100vw-24px))] rounded-[14px] border border-[var(--stroke)] bg-[var(--panel)] p-3 shadow-[0_18px_40px_rgb(0_0_0_/_0.35)] md:top-11"
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="text-[11px] text-[var(--faint)]">VPN tracker</div>
          <div className={`mt-0.5 text-[16px] ${toneClass(report?.status)}`}>{report?.label || "Checking"}</div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <Ghost onClick={() => vpn.run()}>{vpn.busy ? "Checking" : "Check again"}</Ghost>
          <Ghost onClick={() => vpn.setOpen(false)}>Close</Ghost>
        </div>
      </div>
      <p className="mt-2 text-[12px] leading-5 text-[var(--muted)]">{report?.detail || "Looking up the public address for this connection."}</p>
      <div className="mt-3 space-y-1.5 text-[11px] text-[var(--faint)]">
        <div>Public address: {lookup?.ip || "Not read"}</div>
        <div>Place: {lookup?.place || "Unknown"}</div>
        <div>Network: {lookup?.org || lookup?.isp || "Unknown"}</div>
        <div>VPN flag: {lookup?.vpn ? "Yes" : lookup ? "No" : "Unknown"}</div>
        <div>Tor flag: {lookup?.tor ? "Yes" : lookup ? "No" : "Unknown"}</div>
        <div>WebRTC leak: {report?.leak ? "Yes, a different public address showed up" : report ? "No second public address" : "Unknown"}</div>
      </div>
      <p className="mt-3 text-[11px] leading-4 text-[var(--faint)]">
        This is a lookup flag, not a guarantee. /root does not run a VPN. Turn one on yourself if you want the path covered.
      </p>
    </div>
  );
}

export function VpnWarning({ onTelemetry }) {
  const vpn = useVpn();
  if (!vpn?.warn || vpn.report?.status !== "exposed") return null;
  const dismiss = () => {
    writeWarned();
    vpn.setWarn(false);
  };
  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/55 p-4">
      <div role="dialog" aria-modal="true" aria-label="Connection exposed" className="frost-panel w-full max-w-md rounded-2xl border border-[var(--stroke)] p-5">
        <h2 className="text-[18px]">This connection is exposed</h2>
        <p className="mt-2 text-[13px] leading-5 text-[var(--muted)]">
          No VPN or Tor flag showed up for this connection. The public address can be seen by the sites and hosts on the path.
        </p>
        {vpn.report.leak ? <p className="mt-2 text-[12px] leading-5 text-[var(--faint)]">{vpn.report.detail}</p> : null}
        <p className="mt-2 text-[12px] leading-5 text-[var(--faint)]">
          /root does not turn a VPN on for you. Connect one, then check again.
        </p>
        <div className="mt-4 flex flex-wrap justify-end gap-2">
          <Ghost
            onClick={() => {
              dismiss();
              onTelemetry?.();
            }}
          >
            Open Telemetry
          </Ghost>
          <Ghost onClick={() => vpn.run()}>{vpn.busy ? "Checking" : "Check again"}</Ghost>
          <Primary onClick={dismiss}>Continue exposed</Primary>
        </div>
      </div>
    </div>
  );
}
