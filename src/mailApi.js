const MAIL_API = (import.meta.env.VITE_MAIL_API || "/mail").replace(/\/$/, "");

export const MAIL_DOMAIN = "useroot.sh";

export function mailboxFor(address) {
  return String(address || "").trim().toLowerCase() + "@" + MAIL_DOMAIN;
}

export function loginMessage(address) {
  return "Root Mail\n\nOpen " + mailboxFor(address);
}

function tokenKey(address) {
  return "root-mail-token:" + String(address || "").trim().toLowerCase();
}

export function readMailToken(address) {
  try {
    const raw = sessionStorage.getItem(tokenKey(address));
    const parsed = raw ? JSON.parse(raw) : null;
    if (parsed && parsed.address === String(address || "").trim().toLowerCase() && parsed.token) return parsed.token;
  } catch {
    /* ignore */
  }
  return "";
}

export function writeMailToken(address, token, mailbox) {
  sessionStorage.setItem(
    tokenKey(address),
    JSON.stringify({ address: String(address).trim().toLowerCase(), token, mailbox }),
  );
}

export function clearMailToken(address) {
  try {
    sessionStorage.removeItem(tokenKey(address));
  } catch {
    /* ignore */
  }
}

async function mailFetch(path, { token, method = "GET", body } = {}) {
  const headers = {};
  if (token) headers.Authorization = "Bearer " + token;
  if (body) headers["Content-Type"] = "application/json";
  const response = await fetch(MAIL_API + path, {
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

export function mailInfo() {
  return mailFetch("/health");
}

export function openMailSession({ address, signature }) {
  return mailFetch("/v1/session", { method: "POST", body: { address, signature } });
}

export function listMail(token, folder) {
  return mailFetch("/v1/messages?folder=" + encodeURIComponent(folder || "inbox"), { token });
}

export function readMail(token, id) {
  return mailFetch("/v1/messages/" + encodeURIComponent(id), { token });
}

export function sendMail(token, { to, subject, text }) {
  return mailFetch("/v1/send", { token, method: "POST", body: { to, subject, text } });
}
