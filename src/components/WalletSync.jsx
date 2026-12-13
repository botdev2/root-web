import { useEffect } from "react";
import { useAppState } from "../AppState.jsx";
import { useIdentity } from "../Identity.jsx";
import { shortenAddress } from "../web3/config.js";

export default function WalletSync() {
  const { address, isConnected, mode } = useIdentity();
  const { signIn, signOut, session } = useAppState();

  useEffect(() => {
    if (isConnected && address) {
      if (session?.address !== address) {
        signIn({ name: shortenAddress(address), source: mode === "key" ? "key" : "wallet", address });
      }
      return;
    }
    if (session?.source === "wallet" || session?.source === "key") {
      signOut();
    }
  }, [address, isConnected, session, signIn, signOut]);

  return null;
}
