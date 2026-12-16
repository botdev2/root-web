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

export function listMailKeys(token) {
  return mailFetch("/v1/keys", { token });
}

export function createMailKey(token) {
  return mailFetch("/v1/keys", { token, method: "POST" });
}

export function revokeMailKey(token, id) {
  return mailFetch("/v1/keys/" + encodeURIComponent(id), { token, method: "DELETE" });
}

function xmlEscape(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function appleMailProfile({ mailbox, host, imap, submit, password }) {
  const payload = crypto.randomUUID().toUpperCase();
  const account = crypto.randomUUID().toUpperCase();
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>PayloadDisplayName</key>
  <string>Root Mail</string>
  <key>PayloadIdentifier</key>
  <string>sh.useroot.mail.${xmlEscape(payload)}</string>
  <key>PayloadType</key>
  <string>Configuration</string>
  <key>PayloadUUID</key>
  <string>${xmlEscape(payload)}</string>
  <key>PayloadVersion</key>
  <integer>1</integer>
  <key>PayloadContent</key>
  <array>
    <dict>
      <key>PayloadType</key>
      <string>com.apple.mail.managed</string>
      <key>PayloadVersion</key>
      <integer>1</integer>
      <key>PayloadIdentifier</key>
      <string>sh.useroot.mail.account</string>
      <key>PayloadUUID</key>
      <string>${xmlEscape(account)}</string>
      <key>PayloadDisplayName</key>
      <string>Root Mail</string>
      <key>EmailAccountDescription</key>
      <string>Root Mail</string>
      <key>EmailAccountName</key>
      <string>Root</string>
      <key>EmailAccountType</key>
      <string>EmailTypeIMAP</string>
      <key>EmailAddress</key>
      <string>${xmlEscape(mailbox)}</string>
      <key>IncomingMailServerAuthentication</key>
      <string>EmailAuthPassword</string>
      <key>IncomingMailServerHostName</key>
      <string>${xmlEscape(host)}</string>
      <key>IncomingMailServerPortNumber</key>
      <integer>${Number(imap) || 993}</integer>
      <key>IncomingMailServerUseSSL</key>
      <true/>
      <key>IncomingMailServerUsername</key>
      <string>${xmlEscape(mailbox)}</string>
      <key>IncomingPassword</key>
      <string>${xmlEscape(password)}</string>
      <key>OutgoingMailServerAuthentication</key>
      <string>EmailAuthPassword</string>
      <key>OutgoingMailServerHostName</key>
      <string>${xmlEscape(host)}</string>
      <key>OutgoingMailServerPortNumber</key>
      <integer>${Number(submit) || 587}</integer>
      <key>OutgoingMailServerUseSSL</key>
      <true/>
      <key>OutgoingMailServerUsername</key>
      <string>${xmlEscape(mailbox)}</string>
      <key>OutgoingPassword</key>
      <string>${xmlEscape(password)}</string>
      <key>OutgoingPasswordSameAsIncomingPassword</key>
      <true/>
    </dict>
  </array>
</dict>
</plist>
`;
}

export function downloadText(filename, text, type) {
  const blob = new Blob([text], { type: type || "text/plain" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
