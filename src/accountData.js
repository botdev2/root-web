import { opsFetch, readOpsBearer, readOpsSession } from "./opsApi.js";
import { loginMessage, openMailSession, readMailToken, writeMailToken, mailboxFor, clearMailToken } from "./mailApi.js";

const KEEP_BROWSER = new Set([
  "root-web-theme",
  "root-web-wallpaper",
  "root-web-font",
  "root-web-appearance-rev",
]);

function walletKey(address) {
  return String(address || "").trim().toLowerCase();
}

async function hamrinFetch(path, { address, method = "GET", body } = {}) {
  const headers = {
    "content-type": "application/json",
    "x-wallet": address,
  };
  const token = readOpsBearer(address);
  if (token) headers.authorization = "Bearer " + token;
  const response = await fetch(path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error || "The conversation store did not answer.");
    error.status = response.status;
    throw error;
  }
  return data;
}

function storageRows(store, kind) {
  const items = [];
  try {
    for (let i = 0; i < store.length; i += 1) {
      const key = store.key(i);
      if (!key || !key.startsWith("root-web-")) continue;
      const value = store.getItem(key) || "";
      items.push({
        id: kind + ":" + key,
        title: key,
        detail: KEEP_BROWSER.has(key) ? "appearance, kept on wipe" : value.length + " characters",
        at: "",
        bytes: key.length + value.length,
      });
    }
  } catch {
    /* private mode */
  }
  return items;
}

export function readBrowserAccountData() {
  const local = storageRows(localStorage, "local");
  const session = storageRows(sessionStorage, "session");
  const items = [...local, ...session];
  return {
    address: "",
    host: "Browser",
    stores: [
      {
        id: "browser",
        host: "Browser",
        label: "This browser",
        kept: "Session tokens, layout, project files, trades, and an encrypted browser key if you made one. Values are not shown.",
        count: items.length,
        bytes: items.reduce((sum, item) => sum + (item.bytes || 0), 0),
        oldest: "",
        newest: "",
        naturalWipe: "No calendar wipe. These keys stay until you clear site data or run this wipe. Appearance keys are left in place.",
        items,
      },
    ],
  };
}

export function wipeBrowserAccountData() {
  const drop = (store) => {
    const keys = [];
    try {
      for (let i = 0; i < store.length; i += 1) {
        const key = store.key(i);
        if (key && key.startsWith("root-web-") && !KEEP_BROWSER.has(key)) keys.push(key);
      }
      keys.forEach((key) => store.removeItem(key));
    } catch {
      /* private mode */
    }
    return keys.length;
  };
  return { local: drop(localStorage), session: drop(sessionStorage) };
}

async function mailTokenFor(address, signMessageAsync) {
  const existing = readMailToken(address);
  if (existing) return existing;
  if (typeof signMessageAsync !== "function") return "";
  const signature = await signMessageAsync({ message: loginMessage(address) });
  const opened = await openMailSession({ address, signature });
  writeMailToken(address, opened.token, opened.mailbox || mailboxFor(address));
  return opened.token;
}

async function mailFetch(path, { token, method = "GET", body } = {}) {
  const headers = {};
  if (token) headers.Authorization = "Bearer " + token;
  if (body) headers["Content-Type"] = "application/json";
  const response = await fetch("/mail" + path, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error || "Mail is not reachable.");
    error.status = response.status;
    throw error;
  }
  return data;
}

export async function readAccountLog(address, signMessageAsync) {
  const wallet = walletKey(address);
  const token = readOpsSession(wallet);
  if (!wallet || !token) {
    throw new Error("Sign in with this wallet before reading the data log.");
  }
  const browser = readBrowserAccountData();
  const [hamrin, ops, mail] = await Promise.allSettled([
    hamrinFetch("/v1/account/data", { address: wallet }),
    opsFetch("/api/account/data", { token }),
    (async () => {
      const mailToken = await mailTokenFor(wallet, signMessageAsync);
      if (!mailToken) throw new Error("Open Mail with this wallet to read the mailbox log.");
      return mailFetch("/v1/account/data", { token: mailToken });
    })(),
  ]);
  const hosts = [
    hamrin.status === "fulfilled" ? hamrin.value : { host: "Hamrin", error: hamrin.reason?.message || "Hamrin did not answer.", stores: [] },
    ops.status === "fulfilled" ? ops.value : { host: "Ops", error: ops.reason?.message || "Ops did not answer.", stores: [] },
    mail.status === "fulfilled" ? mail.value : { host: "Mail", error: mail.reason?.message || "Mail did not answer.", stores: [] },
    browser,
  ];
  return {
    address: wallet,
    at: new Date().toISOString(),
    hosts,
    stores: hosts.flatMap((host) => host.stores || []),
  };
}

export async function wipeAccountData(address, signMessageAsync, selection = {}) {
  const wallet = walletKey(address);
  const token = readOpsSession(wallet);
  if (!wallet || !token) {
    throw new Error("Sign in with this wallet before wiping it.");
  }
  const hamrinStores = (selection.hamrin || []).filter((id) => id !== "conversations");
  const opsStores = (selection.ops || []).filter((id) => id !== "repos");
  const mailStores = selection.mail || [];
  const hamrin = hamrinStores.length
    ? await hamrinFetch("/v1/account/wipe", { address: wallet, method: "POST", body: { stores: hamrinStores } })
    : { skipped: true };
  let mail = { skipped: true };
  if (mailStores.length) {
    try {
      const mailToken = await mailTokenFor(wallet, signMessageAsync);
      if (mailToken) mail = await mailFetch("/v1/account/wipe", { token: mailToken, method: "POST", body: { stores: mailStores } });
    } catch (error) {
      mail = { error: error.message || "Mail could not be wiped." };
    }
  }
  const ops = opsStores.length ? await opsFetch("/api/account/wipe", { token, method: "POST", body: { stores: opsStores } }) : { skipped: true };
  const browser = selection.browser ? wipeBrowserAccountData() : { skipped: true };
  if (selection.mailSession) clearMailToken(wallet);
  return { hamrin, mail, ops, browser };
}
