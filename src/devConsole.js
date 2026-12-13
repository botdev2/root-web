const GRANT_KEY = "root-web-invite-grant";
export const SHOW_INVITE_KEY = "root-web-show-invite";
export const SHOW_INVITE_EVENT = "root:show-invite";

function devToolsOn() {
  if (import.meta.env.DEV) return true;
  try {
    return localStorage.getItem("root-web-dev") === "1";
  } catch {
    return false;
  }
}

export function primeShowInviteFromUrl() {
  if (typeof window === "undefined") return;
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get("showInvite") === "1" || (devToolsOn() && params.get("devInvite") === "1")) {
      sessionStorage.setItem(SHOW_INVITE_KEY, "1");
    }
  } catch {
    /* ignore */
  }
}

export function consumeShowInviteFlag() {
  try {
    if (sessionStorage.getItem(SHOW_INVITE_KEY) === "1") {
      sessionStorage.removeItem(SHOW_INVITE_KEY);
      return true;
    }
  } catch {
    /* ignore */
  }
  return false;
}

export function inviteGateFromQuery() {
  return consumeShowInviteFlag();
}

function requestShowInviteGate() {
  try {
    sessionStorage.setItem(SHOW_INVITE_KEY, "1");
  } catch {
    /* ignore */
  }
  window.dispatchEvent(new CustomEvent(SHOW_INVITE_EVENT));
}

/** Call from main.jsx before React loads so ?showInvite=1 and console work immediately. */
export function installRootDevConsoleEarly() {
  if (typeof window === "undefined") return;
  primeShowInviteFromUrl();
  window.__rootDev = {
    ...(window.__rootDev || {}),
    showInviteGate: requestShowInviteGate,
    clearInviteGrant: () => {
      try {
        localStorage.removeItem(GRANT_KEY);
      } catch {
        /* ignore */
      }
    },
    enable: () => {
      try {
        localStorage.setItem("root-web-dev", "1");
      } catch {
        /* ignore */
      }
      console.info("[root dev] Reload the page. Then: __rootDev.showInviteGate()");
    },
  };
}

/** Wire React state once App mounts. */
export function installRootDevConsole({ openInviteGate }) {
  if (typeof window === "undefined" || !openInviteGate) return;
  window.__rootDev = {
    ...(window.__rootDev || {}),
    showInviteGate: () => {
      requestShowInviteGate();
      openInviteGate();
    },
  };
  if (devToolsOn()) {
    console.info("[root dev] __rootDev.showInviteGate() · clearInviteGrant() · enable() on production");
  }
}

export function onShowInviteEvent(handler) {
  if (typeof window === "undefined") return () => {};
  const listener = () => handler();
  window.addEventListener(SHOW_INVITE_EVENT, listener);
  return () => window.removeEventListener(SHOW_INVITE_EVENT, listener);
}