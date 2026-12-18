import { useState } from "react";
import { authenticatorUrl } from "../version.js";

export default function EnrollSecret({ secret, address }) {
  const [copied, setCopied] = useState(false);
  const [shown, setShown] = useState(false);
  const href = authenticatorUrl(address);

  const copy = async () => {
    if (!secret) return;
    try {
      await navigator.clipboard.writeText(secret);
      setCopied(true);
    } catch {
      setShown(true);
    }
  };

  return (
    <div className="space-y-2">
      <p className="text-[12.5px] leading-5 text-[var(--muted)]">
        Add this account in the authenticator on this device, then enter the code. The secret stays off the page unless you copy it.
      </p>
      {href ? (
        <a href={href} className="inline-block text-[13px] underline">
          Open authenticator
        </a>
      ) : null}
      {secret ? (
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={copy} className="h-8 rounded-lg border border-[var(--stroke)] px-2.5 text-[12px] hover:bg-[var(--hover)]">
            {copied ? "Copied" : "Copy secret"}
          </button>
          <button type="button" onClick={() => setShown((value) => !value)} className="h-8 rounded-lg border border-[var(--stroke)] px-2.5 text-[12px] hover:bg-[var(--hover)]">
            {shown ? "Hide secret" : "Show secret"}
          </button>
        </div>
      ) : null}
      {shown && secret ? <div className="break-all font-mono text-[12px] text-[var(--ink)]">{secret}</div> : null}
    </div>
  );
}
