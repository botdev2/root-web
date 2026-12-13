import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";

const STORAGE_KEY = "root-web-key-identity";

export function readKeyIdentity() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
    if (!raw?.privateKey || !raw?.address) return null;
    if (!/^0x[0-9a-fA-F]{64}$/.test(raw.privateKey)) return null;
    if (!/^0x[0-9a-fA-F]{40}$/.test(raw.address)) return null;
    return { privateKey: raw.privateKey, address: raw.address };
  } catch {
    return null;
  }
}

function writeKeyIdentity(row) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ privateKey: row.privateKey, address: row.address }));
  return { privateKey: row.privateKey, address: row.address };
}

export function clearKeyIdentity() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

export function createKeyIdentity() {
  const privateKey = generatePrivateKey();
  const address = privateKeyToAccount(privateKey).address;
  return writeKeyIdentity({ privateKey, address });
}

export function importKeyIdentity(raw) {
  let value = String(raw || "").trim().replace(/\s+/g, "");
  if (/^[0-9a-fA-F]{64}$/.test(value)) value = "0x" + value;
  if (!/^0x[0-9a-fA-F]{64}$/.test(value)) {
    throw new Error("Paste a 64-character hex private key.");
  }
  const address = privateKeyToAccount(value).address;
  return writeKeyIdentity({ privateKey: value, address });
}

export function signWithKey(privateKey, message) {
  return privateKeyToAccount(privateKey).signMessage({ message });
}
