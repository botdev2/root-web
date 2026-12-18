import { createContext, useCallback, useContext, useMemo, useState } from "react";
import { useAppKit } from "@reown/appkit/react";
import { useAccount, useSignMessage } from "wagmi";
import LoginDialog from "./components/LoginDialog.jsx";
import { clearKeyIdentity, createKeyIdentity, importKeyIdentity, readKeyStatus, signWithKey, unlockKeyIdentity } from "./keyIdentity.js";

const IdentityContext = createContext(null);

export function IdentityProvider({ children }) {
  const [stored, setStored] = useState(() => readKeyStatus());
  const [key, setKey] = useState(null);
  const [loginOpen, setLoginOpen] = useState(() => Boolean(readKeyStatus()));
  const wagmiAccount = useAccount();
  const { signMessageAsync: walletSign } = useSignMessage();
  const { open } = useAppKit();

  const openLogin = useCallback(() => setLoginOpen(true), []);
  const clearKey = useCallback(() => {
    clearKeyIdentity();
    setKey(null);
    setStored(null);
  }, []);
  const adoptKey = useCallback((next) => {
    setKey(next);
    setStored(next ? { address: next.address, locked: false, legacy: false } : readKeyStatus());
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
      <div className="relative h-full">
      {children}
      {loginOpen ? (
        <LoginDialog
          keyAddress={key?.address || ""}
          storedKey={stored}
          walletConnected={Boolean(wagmiAccount.isConnected && wagmiAccount.address)}
          walletAddress={wagmiAccount.address || ""}
          onClose={() => setLoginOpen(false)}
          onCreate={async (passphrase) => adoptKey(await createKeyIdentity(passphrase))}
          onImport={async (raw, passphrase) => adoptKey(await importKeyIdentity(raw, passphrase))}
          onUnlock={async (passphrase) => adoptKey(await unlockKeyIdentity(passphrase))}
          onCopyKey={() => key?.privateKey || ""}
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
      </div>
    </IdentityContext.Provider>
  );
}

export function useIdentity() {
  const value = useContext(IdentityContext);
  if (!value) throw new Error("useIdentity must be used inside IdentityProvider.");
  return value;
}
