import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";

const STORAGE_KEY = "root-web-key-identity";
const MIN_PASSPHRASE = 8;

function bytesToB64(bytes) {
  let text = "";
  bytes.forEach((value) => {
    text += String.fromCharCode(value);
  });
  return btoa(text);
}

function b64ToBytes(value) {
  const text = atob(value);
  const bytes = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i += 1) bytes[i] = text.charCodeAt(i);
  return bytes;
}

async function deriveKey(password, salt) {
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations: 120000, hash: "SHA-256" },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

function readStored() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
  } catch {
    return null;
  }
}

function validAddress(address) {
  return /^0x[0-9a-fA-F]{40}$/.test(String(address || ""));
}

function validPrivateKey(privateKey) {
  return /^0x[0-9a-fA-F]{64}$/.test(String(privateKey || ""));
}

function requirePassphrase(passphrase) {
  const value = String(passphrase || "");
  if (value.length < MIN_PASSPHRASE) {
    throw new Error("Use a passphrase of at least 8 characters.");
  }
  return value;
}

export function readKeyStatus() {
  const raw = readStored();
  if (!raw || !validAddress(raw.address)) return null;
  if (raw.v === 1 && raw.salt && raw.iv && raw.data) {
    return { address: raw.address, locked: true, legacy: false };
  }
  if (validPrivateKey(raw.privateKey)) {
    return { address: raw.address, locked: true, legacy: true };
  }
  return null;
}

export function clearKeyIdentity() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

async function sealKey(privateKey, address, passphrase) {
  const password = requirePassphrase(passphrase);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(password, salt);
  const cipher = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(privateKey));
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      v: 1,
      address,
      salt: bytesToB64(salt),
      iv: bytesToB64(iv),
      data: bytesToB64(new Uint8Array(cipher)),
    }),
  );
  return { privateKey, address };
}

export async function createKeyIdentity(passphrase) {
  const privateKey = generatePrivateKey();
  const address = privateKeyToAccount(privateKey).address;
  return sealKey(privateKey, address, passphrase);
}

export async function importKeyIdentity(raw, passphrase) {
  let value = String(raw || "").trim().replace(/\s+/g, "");
  if (/^[0-9a-fA-F]{64}$/.test(value)) value = "0x" + value;
  if (!validPrivateKey(value)) {
    throw new Error("Paste a 64-character hex private key.");
  }
  const address = privateKeyToAccount(value).address;
  return sealKey(value, address, passphrase);
}

export async function unlockKeyIdentity(passphrase) {
  const raw = readStored();
  if (!raw || !validAddress(raw.address)) throw new Error("No browser key is stored.");
  if (validPrivateKey(raw.privateKey)) {
    const address = privateKeyToAccount(raw.privateKey).address;
    if (address.toLowerCase() !== String(raw.address).toLowerCase()) {
      throw new Error("The stored key does not match this address.");
    }
    return sealKey(raw.privateKey, address, passphrase);
  }
  if (raw.v !== 1 || !raw.salt || !raw.iv || !raw.data) {
    throw new Error("The stored key could not be read.");
  }
  const password = requirePassphrase(passphrase);
  try {
    const key = await deriveKey(password, b64ToBytes(raw.salt));
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: b64ToBytes(raw.iv) }, key, b64ToBytes(raw.data));
    const privateKey = new TextDecoder().decode(plain);
    if (!validPrivateKey(privateKey)) throw new Error("bad key");
    const address = privateKeyToAccount(privateKey).address;
    if (address.toLowerCase() !== String(raw.address).toLowerCase()) throw new Error("bad key");
    return { privateKey, address };
  } catch {
    throw new Error("That passphrase did not unlock the key.");
  }
}

export function signWithKey(privateKey, message) {
  return privateKeyToAccount(privateKey).signMessage({ message });
}
