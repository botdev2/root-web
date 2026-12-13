import { useIdentity } from "../Identity.jsx";
import { shortenAddress } from "../web3/config.js";

export default function WalletButton({ className = "" }) {
  const { address, isConnected, mode, openLogin, openWallet } = useIdentity();

  if (isConnected && address) {
    return (
      <button
        type="button"
        onClick={() => (mode === "key" ? openLogin() : openWallet())}
        className={`h-[30px] shrink-0 rounded-full border border-[var(--stroke)] px-3 text-[12.5px] text-[var(--ink)] hover:bg-[var(--hover)] ${className}`}
      >
        {mode === "key" ? "Key " : ""}
        {shortenAddress(address)}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={() => openLogin()}
      className={`h-[30px] shrink-0 rounded-full bg-[var(--accent)] px-3.5 text-[12.5px] text-[var(--bg)] hover:opacity-90 ${className}`}
    >
      Log in
    </button>
  );
}
