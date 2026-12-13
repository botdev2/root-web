const REFERRAL_API = "";
export const INVITE_MIN_PALM = 10000;
const CODE_KEY = "root-web-invite-code";
const GRANT_KEY = "root-web-invite-grant";

export function inviteCodeFromLocation() {
  try {
    const path = window.location.pathname.match(/^\/invite\/([A-Za-z0-9]{6,16})\/?$/i);
    if (path) return path[1];
    return new URLSearchParams(window.location.search).get("invite") || "";
  } catch {
    return "";
  }
}

export function rememberInviteCode(code) {
  const value = String(code || "").trim();
  if (!value) return;
  try {
    sessionStorage.setItem(CODE_KEY, value);
  } catch {
    /* storage unavailable */
  }
}

export function readInviteCode() {
  try {
    return sessionStorage.getItem(CODE_KEY) || inviteCodeFromLocation() || "";
  } catch {
    return inviteCodeFromLocation() || "";
  }
}

export function clearInviteCode() {
  try {
    sessionStorage.removeItem(CODE_KEY);
  } catch {
    /* storage unavailable */
  }
}

export function palmOpensAccess(credit) {
  if (!credit) return false;
  const held = Number(credit.held);
  const staked = Number(credit.staked);
  return (Number.isFinite(held) && held >= INVITE_MIN_PALM) || (Number.isFinite(staked) && staked >= INVITE_MIN_PALM);
}

function readGrant() {
  try {
    const raw = localStorage.getItem(GRANT_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeGrant(address) {
  try {
    localStorage.setItem(GRANT_KEY, JSON.stringify({ wallet: String(address || "").toLowerCase(), at: Date.now() }));
  } catch {
    /* storage unavailable */
  }
}

function grantAge(address) {
  const grant = readGrant();
  if (!grant || grant.wallet !== String(address || "").toLowerCase()) return null;
  return Date.now() - Number(grant.at || 0);
}

async function referralFetch(path, { method = "GET", address = "", body } = {}) {
  const headers = { Accept: "application/json" };
  if (address) headers["X-Wallet-Address"] = address;
  if (body) headers["Content-Type"] = "application/json";
  let response;
  try {
    response = await fetch(REFERRAL_API + path, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  } catch {
    throw new Error("The invite service is not reachable.");
  }
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(payload.error || "The invite service did not accept that.");
    error.status = response.status;
    error.payload = payload;
    throw error;
  }
  return payload;
}

export function fetchReferralAccess(address) {
  const wallet = String(address || "").trim();
  return referralFetch("/v1/referrals/access?wallet=" + encodeURIComponent(wallet), { address: wallet });
}

export function createReferralLink(address) {
  const wallet = String(address || "").trim();
  return referralFetch("/v1/referrals/link", { method: "POST", address: wallet, body: { wallet } });
}

export function redeemReferral(address, code) {
  const wallet = String(address || "").trim();
  return referralFetch("/v1/referrals/redeem", {
    method: "POST",
    address: wallet,
    body: { code, wallet },
  });
}

export async function hasInviteAccess(address, credit) {
  if (!address) return false;
  if (palmOpensAccess(credit)) return true;
  const age = grantAge(address);
  if (age != null && age < 15 * 60 * 1000) return true;
  try {
    const access = await fetchReferralAccess(address);
    if (access?.allowed) {
      writeGrant(address);
      return true;
    }
    return false;
  } catch {
    return age != null && age < 24 * 60 * 60 * 1000;
  }
}

export function rememberInviteGrant(address) {
  writeGrant(address);
}

export function flattenGenerations(root) {
  const generations = [[], [], []];
  function walk(nodes, depth, via) {
    if (!nodes || depth > 2) return;
    for (const node of nodes) {
      generations[depth].push({
        id: node.id,
        label: node.label || "Referee",
        detail: node.detail || "",
        via,
      });
      walk(node.children, depth + 1, node.label || "Referee");
    }
  }
  walk(root && root.children, 0, "You");
  return generations;
}
