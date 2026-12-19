import { isAbe } from "./opsApi.js";
import { LOCAL_QWEN_ID } from "./models.js";

export const LOCAL_QWEN_ORIGIN = "http://127.0.0.1:11435";
const TOKEN_KEY = "root-web-local-qwen-token";
const CHATS_KEY = "root-web-local-qwen-chats";

export function isLocalQwen(id) {
  return id === LOCAL_QWEN_ID;
}

export function canUseLocalQwen(address) {
  return isAbe(address);
}

export function readLocalQwenToken() {
  try {
    return localStorage.getItem(TOKEN_KEY) || "";
  } catch {
    return "";
  }
}

export function writeLocalQwenToken(token) {
  try {
    const value = String(token || "").trim();
    if (value) localStorage.setItem(TOKEN_KEY, value);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* private mode */
  }
}

export function readLocalQwenChatIds() {
  try {
    const rows = JSON.parse(localStorage.getItem(CHATS_KEY) || "[]");
    return Array.isArray(rows) ? rows.filter((id) => /^[a-f0-9]{24}$/.test(id)) : [];
  } catch {
    return [];
  }
}

export function rememberLocalQwenChat(id) {
  if (!/^[a-f0-9]{24}$/.test(id || "")) return;
  try {
    const next = [id, ...readLocalQwenChatIds().filter((item) => item !== id)].slice(0, 40);
    localStorage.setItem(CHATS_KEY, JSON.stringify(next));
  } catch {
    /* private mode */
  }
}

export function isLocalQwenChat(id) {
  return readLocalQwenChatIds().includes(id);
}

async function localCall(path, { address, method = "GET", body } = {}) {
  if (!canUseLocalQwen(address)) {
    throw new Error("Only the Abe wallet can use the local Qwen model.");
  }
  const token = readLocalQwenToken();
  if (!token) {
    throw new Error("Paste the local Qwen token in Settings, Models.");
  }
  let response;
  try {
    response = await fetch(LOCAL_QWEN_ORIGIN + path, {
      method,
      headers: {
        "content-type": "application/json",
        authorization: "Bearer " + token,
        "x-wallet": address,
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error("The local Qwen server is not running on this PC.");
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || "The local Qwen server did not answer.");
  }
  return data;
}

export async function probeLocalQwen() {
  try {
    const response = await fetch(LOCAL_QWEN_ORIGIN + "/health");
    const data = await response.json().catch(() => ({}));
    if (!response.ok) return { ok: false };
    return data;
  } catch {
    return { ok: false };
  }
}

export function localQwenStatus(address) {
  return localCall("/v1/status", { address });
}

export function createLocalQwenConversation(address, body) {
  return localCall("/v1/conversations", { address, method: "POST", body }).then((data) => {
    if (data?.conversation?.id) rememberLocalQwenChat(data.conversation.id);
    return data;
  });
}

export function listLocalQwenConversations(address) {
  return localCall("/v1/conversations", { address });
}

export function loadLocalQwenConversation(address, id) {
  return localCall("/v1/conversations/" + encodeURIComponent(id), { address });
}

export function sendLocalQwenTurn(address, body) {
  return localCall("/v1/chat/turn", { address, method: "POST", body }).then((data) => {
    if (data?.conversation?.id) rememberLocalQwenChat(data.conversation.id);
    return data;
  });
}
