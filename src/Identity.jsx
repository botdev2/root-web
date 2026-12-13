import { createContext, useCallback, useContext, useMemo, useState } from "react";
import { useAppKit } from "@reown/appkit/react";
import { useAccount, useSignMessage } from "wagmi";
import LoginDialog from "./components/LoginDialog.jsx";
import { clearKeyIdentity, createKeyIdentity, importKeyIdentity, readKeyIdentity, signWithKey } from "./keyIdentity.js";

const IdentityContext = createContext(null);

export function IdentityProvider({ children }) {
  const [key, setKey] = useState(() => readKeyIdentity());
  const [loginOpen, setLoginOpen] = useState(false);
  const wagmiAccount = useAccount();
  const { signMessageAsync: walletSign } = useSignMessage();
  const { open } = useAppKit();

  const openLogin = useCallback(() => setLoginOpen(true), []);
  const clearKey = useCallback(() => {
    clearKeyIdentity();
    setKey(null);
  }, []);
  const adoptKey = useCallback((next) => {
    setKey(next);
  }, []);

  const value = useMemo(() => {
    const openWallet = () => open({ view: wagmiAccount.isConnected ? "Account" : "Connect" });
    if (key?.address && key?.privateKey) {
      return {
        address: key.address,
        isConnected: true,
        mode: "key",
        signMessageAsync: ({ message }) => signWithKey(key.privateKey, message),
        openLogin,
        clearKey,
        openWallet,
      };
    }
    return {
      address: wagmiAccount.address,
      isConnected: Boolean(wagmiAccount.isConnected && wagmiAccount.address),
      mode: wagmiAccount.isConnected ? "wallet" : "",
      signMessageAsync: walletSign,
      openLogin,
      clearKey,
      openWallet,
    };
  }, [key, wagmiAccount.address, wagmiAccount.isConnected, walletSign, openLogin, clearKey, open]);

  return (
    <IdentityContext.Provider value={value}>
      {children}
      {loginOpen ? (
        <LoginDialog
          keyIdentity={key}
          walletConnected={Boolean(wagmiAccount.isConnected && wagmiAccount.address)}
          walletAddress={wagmiAccount.address || ""}
          onClose={() => setLoginOpen(false)}
          onCreate={() => adoptKey(createKeyIdentity())}
          onImport={(raw) => adoptKey(importKeyIdentity(raw))}
          onClearKey={clearKey}
          onConnectWallet={() => {
            setLoginOpen(false);
            open({ view: wagmiAccount.isConnected ? "Account" : "Connect" });
          }}
          onUseWallet={() => {
            clearKey();
            setLoginOpen(false);
          }}
        />
      ) : null}
    </IdentityContext.Provider>
  );
}

export function useIdentity() {
  const value = useContext(IdentityContext);
  if (!value) throw new Error("useIdentity must be used inside IdentityProvider.");
  return value;
}
