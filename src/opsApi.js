export const OPS_ORIGIN = "https://ops.palmaierc.com";

export const OPS_LINKS = [
  { label: "Hosting", href: `${OPS_ORIGIN}/` },
  { label: "Domains", href: `${OPS_ORIGIN}/domains` },
  { label: "Ops Hub", href: `${OPS_ORIGIN}/hub` },
  { label: "Plans", href: `${OPS_ORIGIN}/#plans` },
  { label: "palm-ops", href: "https://github.com/botdev2/palm-ops" },
  { label: "palm-ops-backend", href: "https://github.com/botdev2/palm-ops-backend" },
];

export const OPS_PANELS = [
  {
    id: "hosting",
    label: "Hosting",
    href: `${OPS_ORIGIN}/`,
    detail: "Ship a site from git or a zip. The wallet is the account.",
  },
  {
    id: "domains",
    label: "Domains",
    href: `${OPS_ORIGIN}/domains`,
    detail: "Ops takes the name. You stay off the public record.",
  },
  {
    id: "hub",
    label: "Ops Hub",
    href: `${OPS_ORIGIN}/hub`,
    detail: "Git owned by the address. No username to create.",
  },
];

const SESSION_KEY = "root-web-ops-session";
export const OPS_SESSION_TTL_MS = 12 * 60 * 60 * 1000;
export const MAX_REPOS = 3;
export const ABE_WALLET = "0x96bf85e2f144389585eea8fd250e5a8675ff1abe";

export function isAbe(address) {
  return walletKey(address) === walletKey(ABE_WALLET);
}

export function repoLimit(address) {
  return isAbe(address) ? Number.POSITIVE_INFINITY : MAX_REPOS;
}

export function walletKey(address) {
  return String(address || "").toLowerCase().replace(/^0x/, "");
}

function sameWallet(left, right) {
  const a = walletKey(left);
  const b = walletKey(right);
  return a.length === 40 && a === b;
}

function dropStoredSession() {
  try {
    sessionStorage.removeItem(SESSION_KEY);
  } catch {
    /* private mode */
  }
  try {
    localStorage.removeItem(SESSION_KEY);
  } catch {
    /* private mode */
  }
}

function readRawSession() {
  try {
    localStorage.removeItem(SESSION_KEY);
  } catch {
    /* private mode */
  }
  try {
    const raw = sessionStorage.getItem(SESSION_KEY) || "";
    if (!raw.startsWith("{")) {
      if (raw) sessionStorage.removeItem(SESSION_KEY);
      return null;
    }
    const parsed = JSON.parse(raw);
    const exp = Number(parsed?.exp);
    if (!parsed?.token || !parsed?.address || !sameWallet(parsed.address, parsed.address) || !Number.isFinite(exp) || exp <= Date.now()) {
      sessionStorage.removeItem(SESSION_KEY);
      return null;
    }
    return { token: parsed.token, address: parsed.address, exp };
  } catch {
    return null;
  }
}

export function readOpsSession(address) {
  const row = readRawSession();
  if (!row?.token || !sameWallet(row.address, address)) return "";
  return row.token;
}

export function readOpsBearer(address) {
  const row = readRawSession();
  if (!row?.token) return "";
  if (address && !sameWallet(row.address, address)) return "";
  return row.token;
}

export function readOpsWallet() {
  return readRawSession()?.address || "";
}

export function writeOpsSession(token, address, exp) {
  dropStoredSession();
  if (!token || !sameWallet(address, address)) return;
  const given = Number(exp);
  const deadline = Number.isFinite(given) && given > Date.now() ? given : Date.now() + OPS_SESSION_TTL_MS;
  try {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify({ token, address, exp: deadline }));
  } catch {
    /* private mode */
  }
}

export function reposForWallet(repos, address) {
  const key = walletKey(address);
  const list = Array.isArray(repos) ? repos : [];
  if (list.some((item) => item?.space === "yours" && item.owner !== key)) {
    const error = new Error("Ops returned repositories for a different wallet.");
    error.status = 401;
    throw error;
  }
  return list.filter((item) => item?.space !== "yours" || item.owner === key);
}

export async function claimOpsSession(address) {
  if (!sameWallet(address, address)) {
    writeOpsSession("", "");
    return "";
  }
  const row = readRawSession();
  if (!row?.token) return "";
  if (row.address && !sameWallet(row.address, address)) {
    writeOpsSession("", "");
    return "";
  }
  let me;
  try {
    me = await opsFetch("/api/auth/me", { token: row.token });
  } catch (error) {
    if (error.status === 401) {
      writeOpsSession("", "");
      return "";
    }
    throw error;
  }
  if (me?.guest || !sameWallet(me?.address, address)) {
    writeOpsSession("", "");
    return "";
  }
  writeOpsSession(row.token, me.address, row.exp);
  return row.token;
}

export async function acceptOpsSession(address, session) {
  const token = session?.token || "";
  if (!token) throw new Error("Ops did not sign this wallet in.");
  const me = await opsFetch("/api/auth/me", { token });
  if (me?.guest || !sameWallet(me?.address, address)) {
    writeOpsSession("", "");
    throw new Error("That session belongs to a different wallet.");
  }
  writeOpsSession(token, me.address);
  return token;
}

export async function signOpsSession(address, signMessageAsync) {
  if (!sameWallet(address, address) || typeof signMessageAsync !== "function") {
    throw new Error("Connect the wallet this account should use.");
  }
  const nonce = await opsFetch("/api/auth/nonce", { method: "POST", body: { address, client: "ops" } });
  const message = String(nonce?.message || "");
  if (!message.toLowerCase().includes("address: " + String(address).toLowerCase())) {
    throw new Error("Ops asked for a different wallet.");
  }
  const signature = await signMessageAsync({ message });
  const next = await opsFetch("/api/auth/verify", { method: "POST", body: { address, signature } });
  if (next?.challenge) return next;
  if (!sameWallet(next?.address, address)) throw new Error("Ops did not sign this wallet in.");
  const token = await acceptOpsSession(address, next);
  return { token, address: next.address };
}

export function hubRepoUrl(owner, name) {
  return `${OPS_ORIGIN}/hub?repo=${encodeURIComponent(`${owner}/${name}`)}`;
}

export function hubCloneUrl(owner, name) {
  return `${OPS_ORIGIN}/hub/${owner}/${name}.git`;
}

export async function createHubProject({ token, name, about, files }) {
  const created = await opsFetch("/api/hub/repos", {
    token,
    method: "POST",
    body: { name, about: about || "A /root project." },
  });
  const owner = created.owner;
  const repo = created.name || name;
  const paths = Object.keys(files || {});
  if (owner && paths.length) {
    const form = new FormData();
    form.append("branch", created.branch || "main");
    form.append("message", "Seed /root project files");
    form.append("manifest", JSON.stringify(paths));
    for (const filePath of paths) {
      form.append("files", new Blob([String(files[filePath] ?? "")], { type: "text/plain" }), filePath);
    }
    await opsUpload(`/api/hub/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/files`, { token, form });
  }
  return created;
}

export async function publishHubSite({ token, name, owner, repo, branch, buildPack = "dockerfile", port = "3000" }) {
  if (!token) throw new Error("Sign in with the connected wallet.");
  if (!owner || !repo) throw new Error("Create the Hub repository first.");
  return opsFetch("/api/apps", {
    token,
    method: "POST",
    body: {
      source: "hub",
      name: name || repo,
      repository: `${owner}/${repo}`,
      branch: branch || "main",
      port,
      buildPack,
    },
  });
}

export function readWorkspace(token) {
  return opsFetch("/api/workspace", { token });
}

export function saveWorkspaceMember(token, address, repos, role) {
  return opsFetch("/api/workspace/members", { method: "POST", token, body: { address, repos, role } });
}

export function removeWorkspaceMember(token, address) {
  return opsFetch(`/api/workspace/members/${encodeURIComponent(address)}`, { method: "DELETE", token });
}

export async function readHubApps(token) {
  const data = await opsFetch("/api/apps", { token });
  return Array.isArray(data?.apps) ? data.apps : [];
}

export async function writeHubFiles({ token, owner, name, branch, message, files }) {
  const paths = Object.keys(files || {});
  if (!owner || !name || !paths.length) throw new Error("Name the repository and the files to commit.");
  const form = new FormData();
  if (branch) form.append("branch", branch);
  form.append("message", String(message || "Update from /root").slice(0, 120));
  form.append("manifest", JSON.stringify(paths));
  for (const filePath of paths) {
    form.append("files", new Blob([String(files[filePath] ?? "")], { type: "text/plain" }), filePath);
  }
  return opsUpload(`/api/hub/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/files`, { token, form });
}

export async function runHubCommand({ token, owner, name, branch, command, cwd }) {
  if (!token || !owner || !name) throw new Error("Open a repository before running a command.");
  return opsFetch(`/api/hub/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/run`, {
    token,
    method: "POST",
    body: { branch: branch || "", command, cwd: cwd || "" },
  });
}

export async function deleteHubRepo({ token, owner, name }) {
  if (!token || !owner || !name) throw new Error("Sign in before deleting a repository.");
  return opsFetch(`/api/hub/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}`, {
    token,
    method: "DELETE",
  });
}

export async function deleteHubFile({ token, owner, name, branch, path }) {
  if (!token || !owner || !name) throw new Error("Open a repository before deleting a file.");
  return opsFetch(`/api/hub/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/delete`, {
    token,
    method: "POST",
    body: { branch: branch || "", path },
  });
}

export async function opsUpload(path, { token, form }) {
  let response;
  try {
    response = await fetch(`${OPS_ORIGIN}${path}`, {
      method: "POST",
      headers: token ? { authorization: `Bearer ${token}` } : {},
      body: form,
    });
  } catch {
    throw new Error("Ops did not answer. Check the connection and try again.");
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error || `Ops returned ${response.status}.`);
    error.status = response.status;
    throw error;
  }
  return data;
}

export async function opsFetch(path, { token, method = "GET", body } = {}) {
  const headers = {};
  if (token) headers.authorization = `Bearer ${token}`;
  if (body !== undefined) headers["content-type"] = "application/json";
  let response;
  try {
    response = await fetch(`${OPS_ORIGIN}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error("Ops did not answer. Check the connection and try again.");
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error || `Ops returned ${response.status}.`);
    error.status = response.status;
    throw error;
  }
  return data;
}
