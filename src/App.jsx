import { useEffect, useMemo, useRef, useState } from "react";
import { useIdentity } from "./Identity.jsx";
import {
  archiveConversation,
  createConversation,
  createNote,
  draftNotes,
  listConversations,
  listDueNotes,
  listNotes,
  listTeam,
  saveWorkerRecord,
  loadConversation,
  pingPresence,
  claimGift,
  readCredits,
  readUserStats,
  removeAllConversations,
  removeConversation,
  replaceNotes,
  reportQuestEvent,
  sendTurn,
  updateNote,
} from "./glmChat.js";
import { dueLocalNotes, milesWorkQueue, normalizeNote, todayKey } from "./dayNotes.js";
import { workerById, workerLabel } from "./workers.js";
import { dayPartFromDate } from "./dayClock.js";
import { readCache, writeCache } from "./opsCache.js";
import { claimOpsSession, createHubProject, deleteHubRepo, hubCloneUrl, hubRepoUrl, opsFetch, readOpsSession, repoLimit, reposForWallet, signOpsSession, walletKey, writeOpsSession } from "./opsApi.js";
import { automationDue, runAgentTurn, thinkingTitle } from "./agentRun.js";
import {
  canUseLocalQwen,
  createLocalQwenConversation,
  isLocalQwen,
  isLocalQwenChat,
  listLocalQwenConversations,
  loadLocalQwenConversation,
} from "./localQwen.js";
import { LOCAL_QWEN_ID } from "./models.js";

function liveEdited(hub, held) {
  const now = Date.now();
  const hubTime = Date.parse(String(hub || ""));
  const heldTime = Date.parse(String(held || ""));
  const hubFuture = Number.isNaN(hubTime) || hubTime > now + 2000;
  if (!Number.isNaN(heldTime) && heldTime <= now + 2000 && hubFuture) return held;
  return hub || held || "";
}

function packAvatarWorkspace(turns, files, { title, mode, project, commit } = {}) {
  const chat = (turns || [])
    .filter((item) => item?.text && !item.pending)
    .slice(-8)
    .map((item) => {
      const who = item.role === "user" ? "You" : "Agent";
      return who + ": " + String(item.text || "").replace(/\s+/g, " ").trim().slice(0, 420);
    })
    .join("\n")
    .slice(0, 2500);
  const tree = files && typeof files === "object" ? files : {};
  const names = Object.keys(tree).slice(0, 30);
  const snippets = names
    .slice(0, 8)
    .map((path) => path + "\n" + String(tree[path] || "").slice(0, 360))
    .join("\n\n");
  const commitLine = commit?.message
    ? "Last commit: " + String(commit.message).slice(0, 80) + (commit.files?.length ? " (" + commit.files.join(", ").slice(0, 120) + ")" : "")
    : "";
  const fileBlock = [commitLine, names.length ? "Paths: " + names.join(", ") : "", snippets].filter(Boolean).join("\n\n").slice(0, 3500);
  return {
    workTitle: String(title || "").slice(0, 80),
    workMode: String(mode || "").slice(0, 16),
    chat,
    files: fileBlock,
    project: String(project || "").slice(0, 80),
  };
}
import { desktopSeedFiles, projectFolderName } from "./projectSeed.js";
import { applyTheme, DEFAULT_THEME_ID, findTheme, MARKET_THEME_ID, readSavedThemeId, readSavedWallpaper } from "./themes.js";
import { formatUsd, tapeText, useMarketQuotes } from "./market.js";
import { canFire, crossed, ordersTape, useTradeBook } from "./trades.js";
import { useAppState } from "./AppState.jsx";
import TitleBar from "./components/TitleBar.jsx";
import Sidebar from "./components/Sidebar.jsx";
import SnowLayer from "./components/SnowLayer.jsx";
import HeaderBar from "./components/HeaderBar.jsx";
import { VpnProvider, VpnWarning } from "./components/VpnTracker.jsx";
import HomeView from "./components/HomeView.jsx";
import ChatView from "./components/ChatView.jsx";
import SettingsView from "./components/SettingsView.jsx";
import Composer from "./components/Composer.jsx";
import AvatarOverlay from "./components/AvatarOverlay.jsx";
import MilesGreetingPopup from "./components/MilesGreetingPopup.jsx";
import GuideCursor from "./components/GuideCursor.jsx";
import { playGuide } from "./avatarGuide.js";
import { matchHotkey } from "./hotkeys.js";
import {
  buildGreeting,
  markGreetingShown,
  saveLeftOff,
  shouldShowGreeting,
  trackActivity,
  viewLabel,
} from "./milesGreeting.js";
import FilesInspector from "./components/FilesInspector.jsx";
import CommandPalette from "./components/CommandPalette.jsx";
import HotkeysOverlay from "./components/HotkeysOverlay.jsx";
import ShipFlow from "./components/ShipFlow.jsx";
import Toast from "./components/Toast.jsx";
import AchievementToasts from "./components/AchievementToasts.jsx";
import AutomationsView from "./components/views/AutomationsView.jsx";
import ReasoningView from "./components/views/ReasoningView.jsx";
import OpsView from "./components/views/OpsView.jsx";
import MailView from "./components/views/MailView.jsx";
import NotesView from "./components/views/NotesView.jsx";
import AccountView from "./components/views/AccountView.jsx";
import TelemetryView from "./components/views/TelemetryView.jsx";
import HelpView from "./components/views/HelpView.jsx";
import { findEpisode } from "./tour/episodes.js";
import { findClassroom } from "./classroom/episodes.js";
import Classroom from "./components/Classroom.jsx";
import TemplatesView from "./components/views/TemplatesView.jsx";
import BillingView from "./components/views/BillingView.jsx";
import QuestsView from "./components/views/QuestsView.jsx";
import EditorView from "./components/views/EditorView.jsx";
import WorkspaceView from "./components/views/WorkspaceView.jsx";
import MarketsView from "./components/views/MarketsView.jsx";
import TradesView, { TradesIntro } from "./components/views/TradesView.jsx";
import MarketTape from "./components/MarketTape.jsx";
import SignupOverlay from "./components/SignupOverlay.jsx";
import InviteGate from "./components/InviteGate.jsx";
import { hasInviteAccess, inviteCodeFromLocation, rememberInviteCode } from "./referrals.js";
import { consumeShowInviteFlag, installRootDevConsole, onShowInviteEvent } from "./devConsole.js";
import WalletSync from "./components/WalletSync.jsx";
import DayTasksToggle from "./components/DayTasksToggle.jsx";
import Tour from "./components/Tour.jsx";
import { DockTargets, LayoutBar, useLayout } from "./layout.jsx";
import { guideSeen } from "./components/FirstRunGuide.jsx";
import MobileDock, { useMobileShell } from "./components/MobileDock.jsx";

const CHAT_VIEWS = new Set(["home", "chat", "markets", "trades"]);

export default function App() {
  const state = useAppState();
  const { layout, setEditing, reset: resetLayout } = useLayout();
  const {
    seedFiles,
    replaceFiles,
    replaceFileInfo,
    noteFile,
    replaceCommits,
    recordCommit,
    finishAutomationRun,
    setProjectId,
    mode,
    setMode,
    model,
    setModel,
    notice,
    dayTasksEnabled,
    setDayTasksEnabled,
    brainEnabled,
    files,
    fileInfo,
    automations,
    prefs,
    togglePref,
    setPrefs,
    dayGoals,
    setDayGoals,
    toggleDayGoal,
    addDayGoal,
    updateDayGoal,
  } = state || {};
  // One switch for the composer pill and Settings; the Brain flag also counts.
  const autoPrompt = !!(prefs?.autoprompt || brainEnabled?.["autoprompt.rewrite"]);
  const webOn = prefs?.web !== false;
  const [themeId, setThemeId] = useState(readSavedThemeId);
  const [wallpaperId, setWallpaperId] = useState(readSavedWallpaper);
  const [view, setView] = useState(() => {
    try {
      if (inviteCodeFromLocation()) return "account";
      const id = new URLSearchParams(window.location.search).get("view") || "home";
      if (id === "crawler") return "home";
      if (id === "plugins" || id === "marketplace") return "workspace";
      return id;
    } catch {
      return "home";
    }
  });
  const [sessionId, setSessionId] = useState(null);
  const [sessionTitle, setSessionTitle] = useState("New Agent");
  const [draft, setDraft] = useState("");
  const [local, setLocal] = useState({});
  const [filesOpen, setFilesOpen] = useState(false);
  const [avatarOn, setAvatarOn] = useState(() => {
    try {
      return localStorage.getItem("root-web-avatar-on") === "1";
    } catch {
      return false;
    }
  });
  const [milesHello, setMilesHello] = useState(null);
  const [milesWork, setMilesWork] = useState(null);
  const [workerRecords, setWorkerRecords] = useState([]);
  const [milesFocus, setMilesFocus] = useState(null);
  const notesSynced = useRef("");
  const milesTried = useRef(new Set());
  const milesDrainOn = useRef(false);
  const composeEpoch = useRef(0);
  const milesPending = useRef([]);
  const milesStop = useRef(false);
  const milesQueueRef = useRef(async () => {});
  const milesNameRef = useRef(null);
  const milesHelloRef = useRef(null);
  const dayGoalsRef = useRef(dayGoals);
  dayGoalsRef.current = dayGoals;
  milesHelloRef.current = milesHello;
  const milesTrackViews = useRef(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [hotkeysOpen, setHotkeysOpen] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const [connectOpen, setConnectOpen] = useState(() => {
    try {
      const search = new URLSearchParams(window.location.search);
      if (search.has("tour") || search.has("episode")) return false;
    } catch {
      /* ignore */
    }
    return !guideSeen();
  });
  const [settingsTab, setSettingsTab] = useState("appearance");
  const [attachments, setAttachments] = useState([]);
  const [unlockOpen, setUnlockOpen] = useState(false);
  const [activeChats, setActiveChats] = useState({});
  const [cloudSessions, setCloudSessions] = useState([]);
  const [convoMax, setConvoMax] = useState(10);
  const [opsToken, setOpsToken] = useState("");
  const [opsProjects, setOpsProjects] = useState(null);
  const [opsProjectId, setOpsProjectId] = useState("");
  const [usagePercent, setUsagePercent] = useState(0);
  const [credit, setCredit] = useState(null);
  const [inviteOpen, setInviteOpen] = useState(false);
  const inviteWait = useRef(null);
  const inviteMutedUntil = useRef(0);
  const [userStats, setUserStats] = useState(null);
  const { address, isConnected, signMessageAsync, openLogin } = useIdentity();
  const opsSignAttempt = useRef("");
  const signOpsRef = useRef(signMessageAsync);
  signOpsRef.current = signMessageAsync;
  const sendRef = useRef(() => {});
  const guideRun = useRef(0);
  const [guideCursor, setGuideCursor] = useState({ x: -80, y: -80, show: false, tap: 0, rect: null });
  const [dayTasksIdle, setDayTasksIdle] = useState(false);
  const mobile = useMobileShell();
  const [editorFile, setEditorFile] = useState("README.md");
  const [tour, setTour] = useState(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const flag = params.get("tour");
      const episode = params.get("episode");
      if (episode && findClassroom(episode)) return { classroom: episode };
      if (episode && findEpisode(episode)) return { auto: false, episode };
      if (flag === "auto") return { auto: true };
      if (flag === "1" || flag === "true") return { auto: false };
    } catch {
      /* ignore */
    }
    return null;
  });
  const [lastCommit, setLastCommit] = useState(null);
  const theme = useMemo(() => findTheme(themeId), [themeId]);
  const marketOn = !!prefs?.marketMode;
  const tradesOn = view === "trades";
  const marketsOpen = view === "markets" || tradesOn;
  const [marketAsk, setMarketAsk] = useState(false);
  const [book, saveBook] = useTradeBook();
  const board = useMarketQuotes(marketsOpen);
  const marketTape =
    marketOn || tradesOn
      ? [
          tapeText(board),
          tradesOn
            ? "Limits: " +
              ordersTape(book) +
              ". Safeguards: wallet must sign Uniswap V2 PALM/WETH; no keys stored; limits only fire while /root is open; not financial advice."
            : "",
        ]
          .filter(Boolean)
          .join("  |  ")
      : "";
  const tourLook = useRef(null);
  const touring = !!tour && !tour.classroom;

  // The tour points at the stock layout, so playing it puts everything back where it started.
  useEffect(() => {
    if (!touring) return;
    setEditing(false);
    resetLayout();
  }, [touring]);

  const customizeLayout = () => {
    if (window.innerWidth < 768) {
      notice?.("Rearranging works on a wider screen. Open /root on a desktop or tablet.");
      return;
    }
    setPaletteOpen(false);
    setNavOpen(false);
    setFilesOpen(false);
    setView("home");
    setSessionId(null);
    setSessionTitle("New Agent");
    setEditing(true);
  };

  // The tour plays in Sakura (Serenity). Your own look comes back when it ends.
  useEffect(() => {
    if (touring && !tourLook.current) {
      tourLook.current = { themeId, wallpaperId };
      setThemeId("serenity");
      setWallpaperId("serenity");
    } else if (!touring && tourLook.current) {
      const back = tourLook.current;
      tourLook.current = null;
      setThemeId(back.themeId);
      setWallpaperId(back.wallpaperId);
    }
  }, [touring]);

  useEffect(() => {
    applyTheme(theme, wallpaperId);
  }, [theme, wallpaperId]);

  useEffect(() => {
    document.documentElement.dataset.market = marketOn ? "on" : "off";
  }, [marketOn]);

  useEffect(() => {
    if (!book.guards.live || book.guards.halt) return;
    const palm = board.quotes.find((item) => item.symbol === "PALM");
    const eth = board.quotes.find((item) => item.symbol === "ETH");
    if (!palm?.price || !board.updatedAt) return;
    if (Date.now() - board.updatedAt > (book.guards.staleMs || 120000)) return;
    let firstHit = null;
    const orders = book.orders.map((order) => {
      if (order.status !== "armed") return order;
      if ((order.skipUntil || 0) > Date.now()) return order;
      if (!crossed(order, palm.price)) return order;
      const check = canFire(book, order, palm.price, eth?.price);
      if (!check.ok) {
        return { ...order, warn: check.reasons[0], skipUntil: Date.now() + 45000 };
      }
      if (!firstHit) firstHit = order;
      return { ...order, status: "triggered", firedAt: new Date().toISOString(), warn: "" };
    });
    if (orders.every((order, index) => order === book.orders[index])) return;
    saveBook({ ...book, orders });
    if (firstHit) {
      notice?.(
        (firstHit.side === "buy" ? "Buy" : "Sell") +
          " limit hit at " +
          formatUsd(palm.price) +
          ". Sign the Uniswap swap in Trades.",
      );
    }
  }, [board.updatedAt]);

  useEffect(() => {
    if (marketOn && themeId !== MARKET_THEME_ID) setThemeId(MARKET_THEME_ID);
  }, [marketOn]);

  const enableMarket = (on) => {
    if (on && !marketOn) {
      setMarketAsk(true);
      return;
    }
    if (!on && marketOn) {
      setPrefs?.({ marketMode: false });
      let prev = null;
      try {
        prev = JSON.parse(localStorage.getItem("root-web-market-prev") || "null");
      } catch {
        /* ignore */
      }
      if (prev?.themeId && prev.themeId !== MARKET_THEME_ID) setThemeId(prev.themeId);
      else if (themeId === MARKET_THEME_ID) setThemeId(DEFAULT_THEME_ID);
      if (prev?.wallpaperId != null) setWallpaperId(prev.wallpaperId);
      notice?.("PALM Market Mode off.");
    }
  };

  const confirmMarket = () => {
    setMarketAsk(false);
    if (marketOn) return;
    try {
      const already = JSON.parse(localStorage.getItem("root-web-market-prev") || "null");
      const prevTheme = themeId === MARKET_THEME_ID ? already?.themeId : themeId;
      const prevWall = themeId === MARKET_THEME_ID ? already?.wallpaperId : wallpaperId;
      localStorage.setItem(
        "root-web-market-prev",
        JSON.stringify({ themeId: prevTheme || DEFAULT_THEME_ID, wallpaperId: prevWall || "none" }),
      );
    } catch {
      /* ignore */
    }
    setPrefs?.({ marketMode: true });
    setThemeId(MARKET_THEME_ID);
    setWallpaperId("none");
    setView("markets");
    notice?.("PALM Market Mode on.");
  };

  const pickTheme = (id) => {
    if (id === MARKET_THEME_ID) {
      enableMarket(true);
      return;
    }
    if (marketOn) setPrefs?.({ marketMode: false });
    setThemeId(id);
    const next = findTheme(id);
    if (next?.wallpaperId) setWallpaperId(next.wallpaperId);
  };

  useEffect(() => {
    if (dayTasksEnabled || view !== "home" || sessionId) {
      setDayTasksIdle(false);
      return;
    }
    let last = Date.now();
    const note = () => {
      last = Date.now();
      setDayTasksIdle(false);
    };
    const tick = window.setInterval(() => {
      if (Date.now() - last >= 10000) setDayTasksIdle(true);
    }, 1000);
    window.addEventListener("pointermove", note);
    window.addEventListener("keydown", note);
    window.addEventListener("pointerdown", note);
    return () => {
      window.clearInterval(tick);
      window.removeEventListener("pointermove", note);
      window.removeEventListener("keydown", note);
      window.removeEventListener("pointerdown", note);
    };
  }, [dayTasksEnabled, view, sessionId]);

  const milesTasksOn = (dayGoals || []).some((note) => note && !note.done && note.milesRemind);
  const milesTasksRef = useRef(false);
  milesTasksRef.current = milesTasksOn;

  const openView = (id) => {
    const next = id === "plugins" || id === "marketplace" ? "workspace" : id;
    setView(next);
    setNavOpen(false);
    if (next === "settings") setSettingsTab("appearance");
  };

  const requestAvatar = (next) => {
    if (milesTasksRef.current) {
      setAvatarOn(false);
      try {
        localStorage.setItem("root-web-avatar-on", "0");
      } catch {
        /* ignore */
      }
      notice?.("Miles is working notes in chat. The avatar stays off until those are done.");
      return;
    }
    setAvatarOn((value) => {
      const on = typeof next === "boolean" ? next : !value;
      try {
        localStorage.setItem("root-web-avatar-on", on ? "1" : "0");
      } catch {
        /* ignore */
      }
      return on;
    });
  };

  const runHotkey = (id) => {
    if (id === "escape") {
      if (hotkeysOpen) setHotkeysOpen(false);
      else if (paletteOpen) setPaletteOpen(false);
      else {
        setNavOpen(false);
        setFilesOpen(false);
        setConnectOpen(false);
        setUnlockOpen(false);
      }
      return;
    }
    if (id === "palette") {
      setHotkeysOpen(false);
      setPaletteOpen(true);
      return;
    }
    if (id === "hotkeys") {
      setPaletteOpen(false);
      setHotkeysOpen(true);
      return;
    }
    if (id === "nav") {
      setNavOpen((open) => !open);
      return;
    }
    if (id === "files") {
      setFilesOpen((open) => !open);
      return;
    }
    if (id === "settings") {
      openView("settings");
      return;
    }
    if (id === "help") {
      openView("help");
      return;
    }
    if (id === "miles") {
      requestAvatar();
      return;
    }
    if (id === "new") {
      setView("home");
      setSessionId(null);
      setSessionTitle("New Agent");
      setDraft("");
      setAttachments([]);
      setNavOpen(false);
      return;
    }
    if (id === "send") {
      sendRef.current?.(draft);
      return;
    }
    if (id === "agent" || id === "ask" || id === "plan") {
      setMode?.(id);
      return;
    }
    if (id === "ship") {
      setConnectOpen(true);
      return;
    }
    if (id === "market") {
      enableMarket(!marketOn);
      return;
    }
    if (id === "paper") {
      setView("help");
    }
  };
  const hotkeyRef = useRef(runHotkey);
  hotkeyRef.current = runHotkey;

  useEffect(() => {
    const onKey = (event) => {
      const id = matchHotkey(event);
      if (!id) return;
      event.preventDefault();
      hotkeyRef.current(id);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (isLocalQwen(model) && !canUseLocalQwen(address)) setModel?.("glm-5.2:cloud");
  }, [address, model, setModel]);

  useEffect(() => {
    if (!isConnected || !address) {
      setCloudSessions([]);
      setLocal({});
      setSessionId(null);
      setSessionTitle("New Agent");
      setUsagePercent(0);
      setCredit(null);
      return;
    }
    if (!opsToken) return undefined;
    let cancelled = false;
    listConversations(address)
      .then((data) => {
        if (cancelled) return;
        const cloud = (data.conversations || []).filter((item) => item.projectId !== "__avatar__");
        setCloudSessions(cloud);
        setConvoMax(data.maxConversations || 10);
        if (data.dropped?.length) notice?.("Older cloud chats were removed. A wallet keeps " + (data.maxConversations || 10) + ".");
        if (canUseLocalQwen(address)) {
          listLocalQwenConversations(address)
            .then((local) => {
              if (cancelled) return;
              const rows = (local.conversations || []).map((item) => ({ ...item, local: true }));
              setCloudSessions((prev) => [...rows, ...prev.filter((item) => !rows.some((row) => row.id === item.id))]);
            })
            .catch(() => {});
        }
      })
      .catch((error) => {
        if (!cancelled) notice?.(error.message || "Conversations did not load.");
      });
    return () => {
      cancelled = true;
    };
  }, [isConnected, address, opsToken]);

  // Opening a tab counts toward the daily challenges. The service ignores repeats and unknown tabs.
  useEffect(() => {
    if (!opsToken || !address) return;
    reportQuestEvent("view:" + view);
  }, [view, opsToken, address]);

  // Pull today's notes from the wallet day ledger (or seed it from local cache once).
  useEffect(() => {
    if (!opsToken || !address) {
      notesSynced.current = "";
      return undefined;
    }
    const day = todayKey();
    const stamp = walletKey(address) + ":" + day;
    if (notesSynced.current === stamp) return undefined;
    notesSynced.current = stamp;
    let cancelled = false;
    (async () => {
      try {
        const [data, team] = await Promise.all([listNotes(address, day), listTeam(address).catch(() => ({ records: [] }))]);
        if (cancelled) return;
        setWorkerRecords(Array.isArray(team.records) ? team.records : []);
        const remote = (data.notes || []).map((item) => normalizeNote(item)).filter(Boolean);
        if (remote.length) {
          setDayGoals?.(remote);
          return;
        }
        const local = (dayGoalsRef.current || []).filter((item) => !item.day || item.day === day);
        if (local.length) {
          const saved = await replaceNotes(address, day, local);
          if (cancelled) return;
          setDayGoals?.((saved.notes || local).map((item) => normalizeNote(item)).filter(Boolean));
        }
      } catch {
        notesSynced.current = "";
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [opsToken, address, setDayGoals]);

  // Miles day-part greeting once per signed-in visit (after a short away).
  // Auto notes run in chat, so the avatar greeting stays down while any are open.
  useEffect(() => {
    if (!opsToken || !address || tour || connectOpen) return;
    if (milesTasksRef.current) {
      setMilesHello(null);
      return;
    }
    if (!shouldShowGreeting(address)) return;
    let cancelled = false;
    (async () => {
      let reminders = dueLocalNotes(dayGoalsRef.current);
      try {
        const data = await listDueNotes(address);
        if (!cancelled && Array.isArray(data.notes)) reminders = data.notes;
      } catch {
        /* local reminders still show */
      }
      if (cancelled || milesTasksRef.current) return;
      setMilesHello(buildGreeting(address, { reminders }));
    })();
    return () => {
      cancelled = true;
    };
  }, [opsToken, address, tour, connectOpen, milesTasksOn]);

  useEffect(() => {
    if (!milesTasksOn) return;
    setAvatarOn(false);
    setMilesHello(null);
    try {
      localStorage.setItem("root-web-avatar-on", "0");
    } catch {
      /* ignore */
    }
  }, [milesTasksOn]);


  useEffect(() => {
    if (!opsToken || !address) {
      milesTrackViews.current = false;
      return;
    }
    if (!milesTrackViews.current) {
      milesTrackViews.current = true;
      return;
    }
    trackActivity(address, { type: "view", label: "Opened " + viewLabel(view) });
  }, [view, opsToken, address]);

  const [claimingGift, setClaimingGift] = useState(false);
  const [repoDelete, setRepoDelete] = useState(null);
  const [repoTyped, setRepoTyped] = useState("");
  const claimChristmas = async () => {
    if (!address || claimingGift || credit?.gift?.claimed) return;
    setClaimingGift(true);
    try {
      const result = await claimGift(address);
      if (result.credit) setCredit(result.credit);
      notice?.(result.granted ? "1 Christmas credit added to this wallet." : "This wallet already claimed the Christmas credit.");
    } catch (error) {
      notice?.(error.message || "That gift could not be claimed.");
    } finally {
      setClaimingGift(false);
    }
  };

  const refreshCredits = async () => {
    if (!opsToken || !address) return;
    try {
      const data = await readCredits(address);
      setCredit(data.credit || null);
    } catch {
      /* the last known balance stays on screen */
    }
  };

  useEffect(() => {
    if (!opsToken || !address) return undefined;
    let cancelled = false;
    readCredits(address)
      .then((data) => {
        if (!cancelled) setCredit(data.credit || null);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [opsToken, address]);

  useEffect(() => {
    let cancelled = false;
    const take = (data) => {
      if (!cancelled && data && Number.isFinite(Number(data.live))) setUserStats(data);
    };
    const pull = () => readUserStats().then(take).catch(() => {});
    const beat = () => pingPresence(isConnected ? address : "").then(take).catch(() => {});
    pull();
    beat();
    const statsTimer = window.setInterval(pull, 15000);
    const beatTimer = window.setInterval(beat, 25000);
    const wake = () => {
      if (!document.hidden) beat();
    };
    document.addEventListener("visibilitychange", wake);
    return () => {
      cancelled = true;
      window.clearInterval(statsTimer);
      window.clearInterval(beatTimer);
      document.removeEventListener("visibilitychange", wake);
    };
  }, [isConnected, address]);

  // The sidebar paints from the last answer while the Hub is asked again.
  useEffect(() => {
    if (!address) return;
    const held = readCache(address, "projects");
    if (held?.length) setOpsProjects((prev) => prev || held);
  }, [address]);

  useEffect(() => {
    if (!isConnected || !address) {
      setOpsToken("");
      setOpsProjects(null);
      return undefined;
    }
    let cancelled = false;
    (async () => {
      try {
        const held = await claimOpsSession(address);
        if (cancelled) return;
        if (held) {
          setOpsToken(held);
          return;
        }
      } catch (error) {
        if (!cancelled) notice?.(error.message || "Ops did not confirm this wallet.");
        return;
      }
      if (cancelled || opsSignAttempt.current === address.toLowerCase()) return;
      opsSignAttempt.current = address.toLowerCase();
      try {
        const session = await signOpsSession(address, (args) => signOpsRef.current(args));
        if (!cancelled && session?.token) setOpsToken(session.token);
      } catch (error) {
        if (!cancelled) notice?.(error.message || "Wallet sign-in was declined.");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isConnected, address]);

  useEffect(() => {
    if (!address) {
      setOpsProjects(null);
      return undefined;
    }
    // Until the wallet is signed in, whatever was cached stays on screen.
    if (!opsToken) return undefined;
    let cancelled = false;
    opsFetch("/api/hub/repos", { token: opsToken })
      .then((data) => {
        if (cancelled) return;
        const yours = reposForWallet(data.repos, address).filter((item) => item.space === "yours" || item.space === "workspace");
        setOpsProjects((prev) => {
          const held = new Map((prev || []).map((item) => [item.id, item.activityAt || ""]));
          const next = yours.map((repo) => {
            const id = `${repo.owner}/${repo.name}`;
            const incoming = repo.commits?.[0]?.date || "";
            const previous = held.get(id) || "";
            const previousTime = Date.parse(String(previous).length === 10 ? `${previous}T00:00:00` : previous);
            const incomingTime = Date.parse(String(incoming).length === 10 ? `${incoming}T00:00:00` : incoming);
            return {
              id,
              label: repo.name,
              remote: hubCloneUrl(repo.owner, repo.name),
              href: hubRepoUrl(repo.owner, repo.name),
              owner: repo.owner,
              branch: repo.branch || "main",
              shared: repo.space === "workspace",
              activityAt: (previousTime || 0) > (incomingTime || 0) ? previous : incoming,
              sessions: [],
            };
          });
          writeCache(address, "projects", next);
          return next;
        });
      })
      .catch((error) => {
        if (cancelled) return;
        if (error.status === 401) {
          writeOpsSession("");
          setOpsToken("");
          setOpsProjects(null);
          return;
        }
        notice?.(error.message || "Ops projects did not load.");
      });
    return () => {
      cancelled = true;
    };
  }, [opsToken, address]);

  const listedProjects = opsProjects || [];
  const listedProjectId = opsProjectId || opsProjects?.[0]?.id || "";
  const activeProject = listedProjects.find((item) => item.id === listedProjectId) || null;

  // Remember desk position for Miles' next login greeting.
  useEffect(() => {
    if (!opsToken || !address) return undefined;
    const snap = () =>
      saveLeftOff(address, {
        view,
        projectId: activeProject?.id || "",
        projectLabel: activeProject?.label || "",
        sessionId: sessionId || "",
        sessionTitle: sessionTitle || "",
        mode,
      });
    const onHide = () => {
      if (document.hidden) snap();
    };
    window.addEventListener("pagehide", snap);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      snap();
      window.removeEventListener("pagehide", snap);
      document.removeEventListener("visibilitychange", onHide);
    };
  }, [opsToken, address, view, activeProject?.id, activeProject?.label, sessionId, sessionTitle, mode]);

  const loadRepoRef = useRef(() => {});
  loadRepoRef.current = () => {
    const owner = activeProject?.owner;
    const name = activeProject?.label;
    const id = activeProject?.id;
    if (!opsToken || !owner || !name || !id || owner !== walletKey(address)) return undefined;
    let cancelled = false;
    opsFetch(`/api/hub/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}`, { token: opsToken })
      .then((detail) => {
        if (cancelled) return;
        const tree = {};
        const info = {};
        const history = detail.commits || [];
        const newest = new Set(history[0]?.files || []);
        const older = new Set();
        for (const commit of history.slice(1)) {
          for (const path of commit.files || []) older.add(path);
        }
        for (const file of detail.files || []) {
          if (!file?.path) continue;
          tree[file.path] = typeof file.content === "string" ? file.content : "";
          const touched = history.find((commit) => (commit.files || []).includes(file.path));
          let status = "";
          if (newest.has(file.path) && !older.has(file.path)) status = "added";
          else if (newest.has(file.path)) status = "modified";
          info[file.path] = {
            edited: liveEdited(touched?.iso || touched?.date || "", fileInfo?.[id]?.[file.path]?.edited || ""),
            status,
            message: file.message || touched?.message || "",
          };
        }
        for (const path of newest) {
          if (tree[path]) continue;
          info[path] = {
            edited: history[0]?.iso || history[0]?.date || "",
            status: "deleted",
            message: history[0]?.message || "",
          };
        }
        replaceFiles?.(id, tree);
        replaceFileInfo?.(id, info);
        replaceCommits?.(
          id,
          history.map((commit) => ({
            hash: commit.sha || "",
            msg: commit.message || "Commit",
            when: commit.iso || commit.date || "",
            files: commit.files || [],
          })),
        );
        if (detail.branch) {
          setOpsProjects((prev) => (prev || []).map((item) => (item.id === id ? { ...item, branch: detail.branch } : item)));
        }
      })
      .catch((error) => {
        if (!cancelled && error.status !== 401) notice?.(error.message || "Repository files did not load.");
      });
    return () => {
      cancelled = true;
    };
  };

  useEffect(() => loadRepoRef.current(), [opsToken, address, activeProject?.id, activeProject?.owner, activeProject?.label]);

  useEffect(() => {
    if (!filesOpen) return undefined;
    return loadRepoRef.current();
  }, [filesOpen, activeProject?.id]);

  const markWritten = (projectRow, payload, message) => {
    const at = new Date().toISOString();
    const current = files?.[projectRow?.id] || {};
    const note = String(message || "Update from /root").slice(0, 72);
    for (const path of Object.keys(payload || {})) {
      noteFile?.(projectRow.id, path, {
        edited: at,
        status: Object.prototype.hasOwnProperty.call(current, path) ? "modified" : "added",
        message: note,
      });
    }
  };

  const createOpsProject = async ({ name, about, files: tree }) => {
    const token = readOpsSession(address);
    if (!token) throw new Error("Sign in with the connected wallet.");
    if (opsToken && token !== opsToken) throw new Error("Sign in with the connected wallet.");
    if (!opsToken) setOpsToken(token);
    if ((opsProjects || []).length >= repoLimit(address)) throw new Error("A wallet can keep 3 repositories.");
    const created = await createHubProject({ token, name, about, files: tree });
    if (created.owner !== walletKey(address)) throw new Error("Ops created that repository for a different wallet.");
    const repoName = created.name || name;
    const row = {
      id: `${created.owner}/${repoName}`,
      label: repoName,
      remote: hubCloneUrl(created.owner, repoName),
      href: hubRepoUrl(created.owner, repoName),
      owner: created.owner,
      branch: created.branch || "main",
      activityAt: new Date().toISOString(),
      sessions: [],
    };
    setOpsProjects((prev) => [row, ...(prev || []).filter((item) => item.id !== row.id)]);
    setOpsProjectId(row.id);
    seedFiles?.(row.id, tree);
    setSessionId(null);
    setSessionTitle("New Agent");
    setView("home");
    setNavOpen(false);
    notice(repoName + " is on the Ops Hub.");
    return row;
  };

  const isArchived = (id) => !!id && cloudSessions.some((item) => item.id === id && item.archived);

  const markArchived = (id) => {
    setCloudSessions((prev) => prev.map((item) => (item.id === id ? { ...item, archived: true } : item)));
  };

  // A chat whose context is full is retired for good: the server stops taking messages for it.
  const retireIfFull = async (cloudId, result) => {
    const full = result?.contextFull === true || (result?.usage?.percent || 0) >= 90;
    if (!full || !/^[a-f0-9]{24}$/.test(cloudId || "")) return false;
    try {
      await archiveConversation(address, cloudId);
    } catch {
      return false;
    }
    markArchived(cloudId);
    notice("This chat's context is full, so it is archived. Start a new chat to keep going.");
    return true;
  };

  const startNewChat = () => {
    composeEpoch.current += 1;
    setView("home");
    setSessionId(null);
    setSessionTitle("New Agent");
    setDraft("");
    setAttachments([]);
    setUsagePercent(0);
    setNavOpen(false);
  };

  const markChatRunning = (id, projectId = "") => {
    if (!id) return;
    setActiveChats((prev) => ({ ...prev, [id]: { projectId: projectId || "" } }));
  };
  const clearChatRunning = (id) => {
    if (!id) return;
    setActiveChats((prev) => {
      if (!prev[id]) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };
  const moveChatRunning = (from, to) => {
    if (!from || !to || from === to) return;
    setActiveChats((prev) => {
      const row = prev[from];
      if (!row) return prev;
      const next = { ...prev };
      delete next[from];
      next[to] = row;
      return next;
    });
  };

  const openSession = async (id, title, nextView = "chat") => {
    setSessionId(id);
    setSessionTitle(title);
    setView(nextView);
    setNavOpen(false);
    if (!address || !/^[a-f0-9]{24}$/.test(id || "")) return;
    try {
      const data = isLocalQwenChat(id) ? await loadLocalQwenConversation(address, id) : await loadConversation(address, id);
      const turns = (data.conversation?.turns || []).map((turn) => ({
        role: turn.role,
        text: turn.text,
        think: turn.think || "",
      }));
      setLocal((prev) => ({ ...prev, [id]: turns }));
      if (data.conversation?.archived) markArchived(id);
      const chars = turns.reduce((sum, turn) => sum + String(turn.text || "").length + String(turn.think || "").length, 0);
      setUsagePercent(Math.min(100, Math.round((Math.ceil(chars / 4) / 8192) * 100)));
    } catch (error) {
      notice(error.message || "That conversation did not load.");
    }
  };

  useEffect(() => {
    if (view !== "trades") return;
    setSessionTitle("Trades");
    setMode?.("ask");
    const sid = book.sessionId;
    if (sid) {
      if (sid !== sessionId) openSession(sid, "Trades", "trades");
      return;
    }
    if (sessionId) setSessionId(null);
  }, [view]);

  const fileSnapshot = () => {
    const tree = files?.[activeProject?.id];
    if (!tree || typeof tree !== "object") return "";
    return Object.entries(tree)
      .map(([path, text]) => "### " + path + "\n" + String(text || "").slice(0, 1500))
      .join("\n\n")
      .slice(0, 6000);
  };

  const avatarWorkspace = useMemo(
    () =>
      packAvatarWorkspace(local[sessionId] || [], files?.[activeProject?.id] || {}, {
        title: sessionTitle,
        mode,
        project: activeProject?.label || "",
        commit: lastCommit,
      }),
    [local, sessionId, files, activeProject?.id, activeProject?.label, sessionTitle, mode, lastCommit],
  );

  useEffect(() => {
    const code = inviteCodeFromLocation();
    if (!code) return;
    rememberInviteCode(code);
    notice?.("Referral saved. You can look around. Root asks for it when you run something.");
  }, []);

  useEffect(() => {
    const open = () => setInviteOpen(true);
    installRootDevConsole({ openInviteGate: open });
    if (consumeShowInviteFlag()) open();
    return onShowInviteEvent(open);
  }, []);

  const ensureInvite = async ({ quiet = false } = {}) => {
    if (!address) return false;
    if (await hasInviteAccess(address, credit)) return true;
    if (quiet && Date.now() < inviteMutedUntil.current) return false;
    const opened = await new Promise((resolve) => {
      inviteWait.current = resolve;
      setInviteOpen(true);
    });
    if (!opened && quiet) inviteMutedUntil.current = Date.now() + 10 * 60 * 1000;
    return opened;
  };

  const send = async (text = draft) => {
    const value = text.trim();
    if (!value && attachments.length === 0) return;
    if (!isConnected || !address) {
      notice("Log in to use Hamrin 1.0.");
      openLogin();
      return;
    }
    if (!(await ensureInvite())) return;
    if (isArchived(sessionId)) {
      notice("This chat is archived and no longer accepts messages. Start a new chat.");
      return;
    }
    const localTurn = canUseLocalQwen(address) && isLocalQwen(model);
    if (!localTurn && credit && credit.remaining <= 0) {
      notice(credit.windowAllowance <= 0
        ? "The 0.5 welcome credits are used up. 1,000 $PALM held or staked = 1 credit per 14-day window. Daily challenges in Achievements earn more."
        : "Hamrin credits for this 14-day window are used up. They reset on " + String(credit.resetsAt || "").slice(0, 10) + ".");
      return;
    }
    const epochAtSend = composeEpoch.current;
    let known = /^[a-f0-9]{24}$/.test(sessionId || "");
    const desk = view === "trades";
    const title = desk ? "Trades" : sessionTitle === "New Agent" && value ? value.slice(0, 42) : sessionTitle;
    const projectId = activeProject?.id || "project";
    if (known && activeChats[sessionId]) return;
    let id = known ? sessionId : "";
    if (!known) {
      try {
        const created = localTurn
          ? await createLocalQwenConversation(address, { title, projectId })
          : await createConversation(address, { title, projectId });
        id = created?.conversation?.id || "";
        if (!/^[a-f0-9]{24}$/.test(id)) throw new Error("The chat could not be opened.");
        const opened = created.conversation || {};
        setCloudSessions((prev) => {
          const dropped = new Set(created.dropped || []);
          const row = {
            id,
            projectId: opened.projectId || projectId,
            title: opened.title || title,
            updatedAt: opened.updatedAt || new Date().toISOString(),
          };
          const max = created.maxConversations || convoMax;
          return [row, ...prev.filter((item) => item.id !== id && !dropped.has(item.id))].slice(0, max);
        });
        if (created.maxConversations) setConvoMax(created.maxConversations);
        if (created.dropped?.length) notice("The oldest cloud chat was removed. A wallet keeps " + (created.maxConversations || 10) + ".");
        if (composeEpoch.current === epochAtSend) {
          setSessionId(id);
          setSessionTitle(opened.title || title);
        }
        known = true;
      } catch (error) {
        notice(error.message || "The chat could not be opened.");
        return;
      }
    } else {
      setCloudSessions((prev) => {
        const prior = prev.find((item) => item.id === id);
        const row = {
          id,
          projectId: prior?.projectId || projectId,
          title: prior?.title || title,
          updatedAt: new Date().toISOString(),
        };
        return [row, ...prev.filter((item) => item.id !== id)].slice(0, convoMax);
      });
    }
    const replyId = "glm-" + Date.now();
    let runId = id;
    markChatRunning(id, projectId);
    setLocal((prev) => ({
      ...prev,
      [id]: [
        ...(prev[id] || []),
        { role: "user", text: value || "Attached files", files: attachments.map((file) => file.name) },
        {
          id: replyId,
          role: "assistant",
          text: "",
          pending: true,
          mode: desk ? "ask" : mode,
          startedAt: Date.now(),
          trace: [{ title: thinkingTitle(mode, 0), state: "active", kind: "spark", detail: "" }],
        },
      ],
    }));
    if (composeEpoch.current === epochAtSend) {
      setSessionId(id);
      setSessionTitle(title);
      setDraft("");
      setAttachments([]);
      setView(desk ? "trades" : "chat");
    }
    try {
      const outcome = await runAgentTurn({
        address,
        conversationId: id,
        project: activeProject,
        token: readOpsSession(address),
        mode: desk ? "ask" : mode,
        allowTools: desk ? false : mode === "agent",
        text: value || "Attached files",
        brain: brainEnabled || {},
        files: fileSnapshot(),
        fileTree: files?.[activeProject?.id] || {},
        autoprompt: desk ? false : autoPrompt,
        web: desk ? true : webOn,
        marketTape,
        title,
        model: localTurn ? LOCAL_QWEN_ID : "glm-5.2:cloud",
        onTrace: ({ steps, startedAt, elapsedMs }) => {
          setLocal((prev) => ({
            ...prev,
            [id]: (prev[id] || []).map((item) => (item.id === replyId ? { ...item, pending: true, text: "", trace: steps, startedAt, elapsedMs: elapsedMs || 0 } : item)),
          }));
        },
        onProject: (projectRow, tree) => {
          setOpsProjects((prev) => [projectRow, ...(prev || []).filter((item) => item.id !== projectRow.id)]);
          setOpsProjectId(projectRow.id);
          seedFiles?.(projectRow.id, tree);
        },
        onWrote: (projectRow, payload, message) => {
          markWritten(projectRow, payload, message);
          seedFiles?.(projectRow.id, payload);
          recordCommit?.(projectRow.id, String(message || "Update from /root").slice(0, 72));
          trackActivity(address, {
            type: "ship",
            label: "Shipped to " + (projectRow.label || "repo"),
            detail: String(message || "Update from /root").slice(0, 120),
          });
          const at = new Date().toISOString();
          setOpsProjects((prev) => (prev || []).map((item) => (item.id === projectRow.id ? { ...item, activityAt: at } : item)));
          setLastCommit((prev) => {
            const now = Date.now();
            const names = Object.keys(payload || {});
            const same = prev && prev.project === projectRow.label && now - prev.at < 120000;
            return { at: now, project: projectRow.label, files: same ? [...new Set([...prev.files, ...names])] : names, message };
          });
          setFilesOpen(true);
          window.setTimeout(() => loadRepoRef.current(), 900);
        },
      });
      const result = outcome.result;
      if (!result) throw new Error("Hamrin 1.0 did not answer.");
      const cloudId = result.conversation?.id || id;
      const turns = (result.conversation?.turns || []).map((turn) => ({
        role: turn.role,
        text: turn.text,
        think: turn.think || "",
      }));
      const lastAssistant = turns.reduce((found, turn, index) => (turn.role === "assistant" ? index : found), -1);
      if (lastAssistant >= 0) {
        turns[lastAssistant] = {
          ...turns[lastAssistant],
          mode: desk ? "ask" : mode,
          trace: outcome.trace || [],
          startedAt: outcome.startedAt,
          elapsedMs: outcome.elapsedMs,
        };
      }
      if (composeEpoch.current === epochAtSend || sessionId === id) setSessionId(cloudId);
      if (cloudId !== id) {
        moveChatRunning(id, cloudId);
        runId = cloudId;
      }
      if (desk) saveBook((current) => ({ ...current, sessionId: cloudId }));
      trackActivity(address, {
        type: "chat",
        label: desk ? "Trades chat with Hamrin" : "Agent chat · " + (title || "New Agent"),
        detail: String(value || "").replace(/\s+/g, " ").trim().slice(0, 120),
      });
      setLocal((prev) => {
        const next = { ...prev };
        for (const dropId of result.dropped || []) delete next[dropId];
        if (id !== cloudId) delete next[id];
        next[cloudId] = turns.length ? turns : (prev[id] || []).map((item) => (item.id === replyId ? { role: "assistant", text: result.text, think: result.think } : item));
        return next;
      });
      setUsagePercent(result.usage?.percent || 0);
      if (result.credit) setCredit(result.credit);
      setCloudSessions((prev) => {
        const dropped = new Set(result.dropped || []);
        const row = {
          id: cloudId,
          projectId: result.conversation?.projectId || activeProject?.id || "project",
          title: result.conversation?.title || title,
          updatedAt: result.conversation?.updatedAt || new Date().toISOString(),
        };
        const max = result.maxConversations || convoMax;
        return [row, ...prev.filter((item) => item.id !== cloudId && !dropped.has(item.id))].slice(0, max);
      });
      if (result.maxConversations) setConvoMax(result.maxConversations);
      if (result.dropped?.length) notice("The oldest cloud chat was removed. A wallet keeps " + (result.maxConversations || 10) + ".");
      await retireIfFull(cloudId, result);
    } catch (error) {
      if (error.archived && known) markArchived(sessionId);
      setLocal((prev) => ({
        ...prev,
        [id]: (prev[id] || []).map((item) => (item.id === replyId ? { role: "assistant", text: error.message || "Hamrin 1.0 did not answer." } : item)),
      }));
    } finally {
      clearChatRunning(runId);
    }
  };
  sendRef.current = send;

  const runLock = useRef(new Set());
  const scheduleRef = useRef(() => {});

  const rememberRepo = (projectRow, tree) => {
    if (!projectRow?.owner || projectRow.owner !== walletKey(address)) return;
    setOpsProjects((prev) => [projectRow, ...(prev || []).filter((item) => item.id !== projectRow.id)]);
    setOpsProjectId(projectRow.id);
    if (tree) seedFiles?.(projectRow.id, tree);
  };

  const runSavedAutomation = async (item, { openChat = false } = {}) => {
    if (!isConnected || !address) throw new Error("Log in to use Hamrin 1.0.");
    if (!(await ensureInvite({ quiet: true }))) throw new Error("Root is invite only. A referral or 10,000 $PALM is required.");
    const token = readOpsSession(address);
    if (!token) throw new Error("Sign in with the connected wallet so the changes can be committed.");
    if (runLock.current.has(item.id)) return null;
    const repo = listedProjects.find((row) => row.id === item.project) || activeProject;
    runLock.current.add(item.id);
    const runChatId = item.conversationId || item.id;
    markChatRunning(runChatId, repo?.id || "");
    const title = item.title || "Automation";
    try {
      const outcome = await runAgentTurn({
        address,
        conversationId: isArchived(item.conversationId) ? "" : item.conversationId || "",
        project: repo,
        token,
        mode: "agent",
        allowTools: true,
        title,
        text: item.instructions || title,
        brain: brainEnabled || {},
        files: repo?.id && files?.[repo.id]
          ? Object.entries(files[repo.id]).map(([path, text]) => "### " + path + "\n" + String(text || "").slice(0, 1500)).join("\n\n").slice(0, 6000)
          : "",
        fileTree: (repo?.id && files?.[repo.id]) || {},
        autoprompt: false,
        onProject: (projectRow, tree) => rememberRepo(projectRow, tree),
        onWrote: (projectRow, payload, message) => {
          markWritten(projectRow, payload, message);
          seedFiles?.(projectRow.id, payload);
          recordCommit?.(projectRow.id, String(message || title).slice(0, 72));
          const at = new Date().toISOString();
          setOpsProjects((prev) => (prev || []).map((item) => (item.id === projectRow.id ? { ...item, activityAt: at } : item)));
        },
      });
      const wrote = outcome.actions || [];
      finishAutomationRun?.(item, {
        ok: true,
        detail: wrote.length ? "Committed " + wrote.slice(0, 4).join(", ") : "Finished with no file changes",
        log: [title, repo?.id || "no repository", ...wrote].join("\n"),
        conversationId: outcome.conversationId,
      });
      const result = outcome.result;
      const cloudId = result?.conversation?.id || outcome.conversationId;
      if (cloudId) {
        const turns = (result?.conversation?.turns || []).map((turn) => ({
          role: turn.role,
          text: turn.text,
          think: turn.think || "",
        }));
        if (turns.length) setLocal((prev) => ({ ...prev, [cloudId]: turns }));
        setCloudSessions((prev) => {
          const row = {
            id: cloudId,
            projectId: result?.conversation?.projectId || repo?.id || "project",
            title: result?.conversation?.title || title,
            updatedAt: result?.conversation?.updatedAt || new Date().toISOString(),
          };
          return [row, ...prev.filter((entry) => entry.id !== cloudId)].slice(0, convoMax);
        });
        if (openChat) {
          setSessionId(cloudId);
          setSessionTitle(title);
          setView("chat");
        }
        await retireIfFull(cloudId, result);
      }
      return outcome;
    } catch (error) {
      finishAutomationRun?.(item, { ok: false, detail: error.message || "The run failed.", log: error.message || "The run failed." });
      throw error;
    } finally {
      clearChatRunning(runChatId);
      runLock.current.delete(item.id);
    }
  };

  scheduleRef.current = async () => {
    if (document.visibilityState === "hidden" || !isConnected || !address) return;
    for (const item of automations || []) {
      if (!automationDue(item) || runLock.current.has(item.id)) continue;
      try {
        await runSavedAutomation(item, { openChat: false });
      } catch {
        /* the run record stores the failure */
      }
    }
  };

  const presentMilesTask = async (note, { index, total, freshChat }) => {
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    const node = document.querySelector(`[data-miles-note="${CSS.escape(String(note.id))}"]`);
    if (node?.scrollIntoView) node.scrollIntoView({ block: "center", behavior: "auto" });
    const box = node?.getBoundingClientRect?.();
    const from = box && box.width > 0 ? { left: box.left, top: box.top, width: box.width, height: box.height } : null;
    setMilesFocus({ note, from, index, total, freshChat, naming: freshChat, leaving: false });
    if (freshChat) return;
    if (reduced) {
      await new Promise((resolve) => setTimeout(resolve, 160));
      setMilesFocus(null);
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 1500));
    setMilesFocus((prev) => (prev ? { ...prev, leaving: true } : prev));
    window.setTimeout(() => setMilesFocus(null), 560);
  };

  const finishMilesName = (title) => {
    const resolve = milesNameRef.current;
    milesNameRef.current = null;
    resolve?.(title || "");
  };

  const runMilesQueue = async (notes, { announce = false } = {}) => {
    if (milesDrainOn.current) return;
    const queue = (Array.isArray(notes) ? notes : milesWorkQueue(dayGoalsRef.current)).filter(
      (item) => item?.id && item.text && !item.done && !milesTried.current.has(item.id),
    );
    if (!queue.length) return;
    if (credit && credit.remaining <= 0) {
      notice?.("Hamrin credits are used up, so the team cannot work the notes yet.");
      return;
    }
    if (!(await ensureInvite())) {
      notice?.("Root is invite only. A referral or 10,000 $PALM opens it.");
      return;
    }
    milesDrainOn.current = true;
    milesStop.current = false;
    setAvatarOn(false);
    setMilesHello(null);
    setDayTasksEnabled?.(true);
    setMode?.("agent");
    let failed = null;
    try {
      for (let index = 0; index < queue.length; index += 1) {
        if (milesStop.current) break;
        const note = queue[index];
        milesTried.current.add(note.id);
        const repo = note.projectId
          ? listedProjects.find((row) => row.id === note.projectId) || { id: note.projectId, label: note.projectLabel || "" }
          : null;
        const known = /^[a-f0-9]{24}$/.test(note.conversationId || "") && !isArchived(note.conversationId);
        const freshChat = !known;
        await presentMilesTask(note, { index: index + 1, total: queue.length, freshChat });
        let title = String(known ? note.conversationTitle || note.text : note.text || "Note").slice(0, 60);
        let pendingId = known ? note.conversationId : "";
        if (freshChat) {
          const named = await new Promise((resolve) => {
            milesNameRef.current = resolve;
          });
          if (!named) {
            milesTried.current.delete(note.id);
            setMilesFocus(null);
            milesStop.current = true;
            break;
          }
          title = String(named).trim().slice(0, 60);
          let created;
          try {
            created = await createConversation(address, { title, projectId: repo?.id || note.projectId || "project" });
          } catch (error) {
            milesTried.current.delete(note.id);
            setMilesFocus(null);
            notice?.(error.message || "The chat could not be opened.");
            milesStop.current = true;
            break;
          }
          pendingId = created?.conversation?.id || "";
          if (!/^[a-f0-9]{24}$/.test(pendingId)) {
            milesTried.current.delete(note.id);
            setMilesFocus(null);
            notice?.("The chat could not be opened.");
            milesStop.current = true;
            break;
          }
          const opened = created.conversation;
          setCloudSessions((prev) => {
            const dropped = new Set(created.dropped || []);
            const row = {
              id: pendingId,
              projectId: opened.projectId || repo?.id || note.projectId || "project",
              title: opened.title || title,
              updatedAt: opened.updatedAt || new Date().toISOString(),
            };
            return [row, ...prev.filter((item) => item.id !== pendingId && !dropped.has(item.id))].slice(0, convoMax);
          });
          setSessionId(pendingId);
          setSessionTitle(opened.title || title);
          setView("chat");
          updateDayGoal?.(note.id, { conversationId: pendingId, conversationTitle: opened.title || title });
          if (opsToken) updateNote(address, note.id, { conversationId: pendingId, conversationTitle: opened.title || title }).catch(() => {});
          setMilesFocus((prev) => (prev ? { ...prev, naming: false, freshChat: false, leaving: true } : prev));
          await new Promise((resolve) => setTimeout(resolve, 560));
          setMilesFocus(null);
        }
        const person = workerById(note.worker) || workerById("ada");
        const replyId = "miles-reply-" + note.id;
        const thread = { id: pendingId };
        setMilesWork({ note: { ...note, conversationId: pendingId, conversationTitle: title }, index: index + 1, total: queue.length, freshChat: false });
        if (repo?.id) setOpsProjectId(repo.id);
        setSessionTitle(title);
        setSessionId(pendingId);
        setView("chat");
        markChatRunning(pendingId, repo?.id || note.projectId || "");
        const shown = [note.text, note.plan ? "Plan:\n" + note.plan : ""].filter(Boolean).join("\n\n");
        setLocal((prev) => ({
          ...prev,
          [pendingId]: [
            ...(prev[pendingId] || []),
            { role: "user", text: shown },
            {
              id: replyId,
              role: "assistant",
              text: "",
              pending: true,
              mode: "agent",
              startedAt: Date.now(),
              trace: [{ title: person.job + " · " + (index + 1) + " of " + queue.length, state: "active", kind: "spark", detail: "" }],
            },
          ],
        }));
        try {
          const tree = (repo?.id && files?.[repo.id]) || {};
          const outcome = await runAgentTurn({
            address,
            conversationId: pendingId,
            project: repo,
            token: readOpsSession(address),
            mode: "agent",
            allowTools: true,
            title,
            text: [
              shown,
              "You are the " + person.job.toLowerCase() + " on this desk. " + person.brief,
              "This job is assigned to you. Finish it in this chat and use the attached repository when there is one.",
              "Reply in a few sentences about what you changed. That reply is the record. Do not paste the file into the chat.",
            ].join("\n\n"),
            brain: brainEnabled || {},
            files: Object.entries(tree)
              .map(([path, body]) => "### " + path + "\n" + String(body || "").slice(0, 1500))
              .join("\n\n")
              .slice(0, 6000),
            fileTree: tree,
            autoprompt: false,
            web: webOn,
            onProject: (projectRow, nextTree) => rememberRepo(projectRow, nextTree),
            onWrote: (projectRow, payload, message) => {
              markWritten(projectRow, payload, message);
              seedFiles?.(projectRow.id, payload);
              recordCommit?.(projectRow.id, String(message || title).slice(0, 72));
            },
            onTrace: ({ steps, startedAt, elapsedMs }) => {
              const id = thread.id;
              setLocal((prev) => ({
                ...prev,
                [id]: (prev[id] || []).map((item) =>
                  item.id === replyId ? { ...item, pending: true, trace: steps, startedAt, elapsedMs: elapsedMs || 0 } : item,
                ),
              }));
            },
            onConversation: (conversation) => {
              const id = conversation?.id;
              if (!id || id === thread.id) return;
              const previous = thread.id;
              thread.id = id;
              const chatTitle = conversation.title || title;
              setSessionId(id);
              setSessionTitle(chatTitle);
              setLocal((prev) => {
                const next = { ...prev, [id]: prev[previous] || prev[id] || [] };
                if (previous !== id) delete next[previous];
                return next;
              });
              setCloudSessions((prev) => {
                const row = {
                  id,
                  projectId: conversation.projectId || repo?.id || note.projectId || "project",
                  title: chatTitle,
                  updatedAt: conversation.updatedAt || new Date().toISOString(),
                };
                return [row, ...prev.filter((item) => item.id !== id && item.id !== previous)].slice(0, convoMax);
              });
              moveChatRunning(previous, id);
              setMilesWork((prev) =>
                prev ? { ...prev, freshChat: false, note: { ...prev.note, conversationId: id, conversationTitle: chatTitle } } : prev,
              );
              updateDayGoal?.(note.id, { conversationId: id, conversationTitle: chatTitle });
              if (opsToken) updateNote(address, note.id, { conversationId: id, conversationTitle: chatTitle }).catch(() => {});
            },
          });
          const result = outcome.result;
          if (!result) throw new Error("Hamrin 1.0 did not answer.");
          const cloudId = result.conversation?.id || pendingId;
          const turns = (result.conversation?.turns || []).map((turn) => ({
            role: turn.role,
            text: turn.text,
            think: turn.think || "",
          }));
          setSessionId(cloudId);
          setLocal((prev) => {
            const next = { ...prev };
            if (pendingId !== cloudId) delete next[pendingId];
            next[cloudId] = turns.length
              ? turns
              : (prev[cloudId] || prev[pendingId] || []).map((item) => (item.id === replyId ? { role: "assistant", text: result.text || "" } : item));
            return next;
          });
          if (result.credit) setCredit(result.credit);
          setCloudSessions((prev) => {
            const row = {
              id: cloudId,
              projectId: result.conversation?.projectId || repo?.id || note.projectId || "project",
              title: result.conversation?.title || title,
              updatedAt: result.conversation?.updatedAt || new Date().toISOString(),
            };
            return [row, ...prev.filter((item) => item.id !== cloudId && item.id !== pendingId)].slice(0, convoMax);
          });
          updateDayGoal?.(note.id, { done: true, conversationId: cloudId, conversationTitle: title });
          if (opsToken) updateNote(address, note.id, { done: true, conversationId: cloudId, conversationTitle: title }).catch(() => {});
          const summary = String(result.text || "")
            .replace(/```[\s\S]*?```/g, " ")
            .replace(/\s+/g, " ")
            .trim()
            .slice(0, 320);
          const recordBody = {
            worker: person.id,
            noteId: note.id,
            text: note.text,
            summary: summary || "Finished " + note.text,
            conversationId: cloudId,
            conversationTitle: title,
          };
          setWorkerRecords((prev) => [{ ...recordBody, id: "local-" + note.id, createdAt: new Date().toISOString() }, ...prev].slice(0, 60));
          if (opsToken) {
            saveWorkerRecord(address, recordBody)
              .then((saved) => {
                if (!saved?.record) return;
                setWorkerRecords((prev) => [saved.record, ...prev.filter((item) => item.id !== "local-" + note.id && item.id !== saved.record.id)].slice(0, 60));
              })
              .catch(() => {});
          }
          trackActivity(address, { type: "chat", label: person.job + " did · " + title, detail: note.projectLabel || "" });
        } catch (error) {
          failed = note;
          const id = thread.id;
          setLocal((prev) => ({
            ...prev,
            [id]: (prev[id] || []).map((item) =>
              item.id === replyId ? { role: "assistant", text: error.message || "The " + workerLabel(note.worker).toLowerCase() + " could not finish this note." } : item,
            ),
          }));
          notice?.(error.message || "The " + workerLabel(note.worker).toLowerCase() + " stopped on that note.");
          break;
        } finally {
          clearChatRunning(thread.id);
        }
      }
    } finally {
      milesDrainOn.current = false;
      if (milesStop.current) notice?.("Stopped. The rest of the notes stay open.");
      if (!failed) setMilesWork(null);
      else setMilesWork((prev) => (prev ? { ...prev, failed: true } : prev));
      const extra = milesPending.current.splice(0);
      if (extra.length && !milesStop.current && !failed) milesQueueRef.current(extra, { announce: true });
    }
  };
  milesQueueRef.current = runMilesQueue;

  const startMilesNotes = (notes) => {
    const list = (Array.isArray(notes) ? notes : []).filter((item) => item?.id && item.text && !item.done && item.milesRemind);
    if (!list.length) {
      notice?.("No open notes are assigned to the team.");
      return;
    }
    for (const item of list) milesTried.current.delete(item.id);
    if (milesDrainOn.current) {
      milesPending.current.push(...list);
      notice?.("A task is already running. This one waits until it finishes.");
      return;
    }
    milesQueueRef.current(list, { announce: true });
  };

  useEffect(() => {
    if (!isConnected || !address || !opsToken) return undefined;
    const timer = window.setInterval(() => scheduleRef.current(), 30000);
    return () => window.clearInterval(timer);
  }, [isConnected, address, opsToken]);

  useEffect(() => {
    if (!opsToken || !address) return undefined;
    const kick = () => {
      if (document.visibilityState === "hidden") return;
      if (milesDrainOn.current) return;
      if (!milesTasksRef.current && (milesHelloRef.current || shouldShowGreeting(address))) return;
      const due = milesWorkQueue(dayGoalsRef.current).filter((item) => item?.id && !milesTried.current.has(item.id));
      if (!due.length) return;
      milesQueueRef.current(due);
    };
    const first = window.setTimeout(kick, milesHello ? 400 : 1200);
    const timer = window.setInterval(kick, 20000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
    };
  }, [opsToken, address, milesHello, dayGoals]);

  const forgetChat = (id) => {
    setCloudSessions((prev) => prev.filter((item) => item.id !== id));
    setLocal((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    if (sessionId === id) {
      setView("home");
      setSessionId(null);
      setSessionTitle("New Agent");
      setDraft("");
      setUsagePercent(0);
    }
  };

  const removeChat = async (session) => {
    if (!address || !session?.id) return;
    if (!window.confirm(`Delete “${session.title || "this chat"}”?`)) return;
    const cloud = /^[a-f0-9]{24}$/.test(session.id);
    if (cloud) {
      try {
        await removeConversation(address, session.id);
      } catch (error) {
        notice(error.message || "That chat could not be deleted.");
        return;
      }
    } else {
      clearChatRunning(session.id);
    }
    forgetChat(session.id);
    notice("Chat deleted.");
  };

  const removeAllChats = async () => {
    if (!address || cloudSessions.length === 0) return;
    if (!window.confirm(`Delete all ${cloudSessions.length} chats?`)) return;
    try {
      await removeAllConversations(address);
    } catch (error) {
      notice(error.message || "The chats could not be deleted.");
      return;
    }
    setCloudSessions([]);
    setLocal({});
    setView("home");
    setSessionId(null);
    setSessionTitle("New Agent");
    setDraft("");
    setUsagePercent(0);
    notice("All chats deleted.");
  };

  const removeProject = (project) => {
    if (!opsToken || !project?.owner || !project?.label || project.shared) return;
    setRepoTyped("");
    setRepoDelete(project);
  };

  const confirmRepoDelete = async () => {
    const project = repoDelete;
    if (!project || repoTyped !== project.label) return;
    const related = cloudSessions.filter((item) => item.projectId === project.id);
    try {
      await deleteHubRepo({ token: opsToken, owner: project.owner, name: project.label });
    } catch (error) {
      notice(error.message || "That project could not be deleted.");
      return;
    }
    await Promise.all(related.map((item) => removeConversation(address, item.id).catch(() => {})));
    setOpsProjects((prev) => (prev || []).filter((item) => item.id !== project.id));
    if (opsProjectId === project.id) setOpsProjectId("");
    for (const item of related) forgetChat(item.id);
    setRepoDelete(null);
    setRepoTyped("");
    notice(project.label + " deleted.");
  };

  const showComposer = CHAT_VIEWS.has(view);
  const startTour = (episode) => {
    setPaletteOpen(false);
    setConnectOpen(false);
    setUnlockOpen(false);
    setFilesOpen(false);
    setNavOpen(false);
    setView("home");
    setSessionId(null);
    setSessionTitle("New Agent");
    if (typeof episode === "string" && findClassroom(episode)) {
      setTour({ classroom: episode });
      return;
    }
    setTour({ auto: false, episode: typeof episode === "string" && findEpisode(episode) ? episode : "" });
  };

  const playAvatarGuide = async (action) => {
    const token = ++guideRun.current;
    const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const moveTo = async (node) => {
      const box = node.getBoundingClientRect();
      node.scrollIntoView?.({ block: "nearest", behavior: "smooth" });
      setGuideCursor({
        x: box.left + Math.min(box.width / 2, 110),
        y: box.top + box.height / 2,
        show: true,
        tap: 0,
        rect: { left: box.left - 6, top: box.top - 6, width: box.width + 12, height: box.height + 12, radius: 12 },
      });
      await pause(720);
    };
    const click = async (node) => {
      await moveTo(node);
      if (guideRun.current !== token) return;
      setGuideCursor((prev) => ({ ...prev, tap: (prev.tap || 0) + 1 }));
      await pause(220);
      if (guideRun.current === token) node.click();
      await pause(180);
    };
    const typeInto = async (node, text) => {
      await moveTo(node);
      if (guideRun.current !== token) return;
      node.focus();
      setDraft("");
      for (let i = 1; i <= text.length; i += 1) {
        if (guideRun.current !== token) return;
        setDraft(text.slice(0, i));
        await pause(16);
      }
      await pause(280);
    };
    try {
      await playGuide(action, {
        alive: () => guideRun.current === token,
        click,
        typeInto,
        setDraft,
        send: (text) => sendRef.current(text),
        openView,
        setMode,
        setFilesOpen,
        setConnectOpen,
        setNavOpen,
        startTour,
        view: () => view,
        openHotkeys: () => setHotkeysOpen(true),
        openPalette: () => setPaletteOpen(true),
        openPaper: () => {
          setView("help");
        },
        newChat: () => {
          setView("home");
          setSessionId(null);
          setSessionTitle("New Agent");
          setDraft("");
          setAttachments([]);
        },
        setTheme: (id) => pickTheme(id),
        setWallpaper: (id) => setWallpaperId(id),
        toggleMarket: () => enableMarket(!marketOn),
        addNote: async (note) => {
          const part = note?.part || dayPartFromDate();
          const created = addDayGoal?.(note?.text, part, {
            day: todayKey(),
            projectId: activeProject?.id || "",
            projectLabel: activeProject?.label || "",
            conversationId: sessionId || "",
            conversationTitle: sessionTitle || "",
            milesRemind: note?.milesRemind !== false,
            worker: note?.worker || "ada",
          });
          setDayTasksEnabled?.(true);
          if (!created || !opsToken || !address) return;
          try {
            const data = await createNote(address, created);
            if (data?.note) updateDayGoal?.(created.id, data.note);
          } catch {
            /* local note still shows */
          }
        },
        runMilesNotes: () => {
          milesTried.current = new Set();
          const due = milesWorkQueue(dayGoalsRef.current);
          if (!due.length) {
            notice?.("No Miles notes are due. Turn on Miles does this for a note.");
            return;
          }
          milesQueueRef.current(due);
        },
      });
    } finally {
      if (guideRun.current === token) {
        await pause(500);
        setGuideCursor((prev) => ({ ...prev, show: false, rect: null }));
      }
    }
  };

  if (!state) return null;

  return (
    <div className="relative isolate h-full min-h-0 overflow-hidden">
      {wallpaperId !== "none" && <div className="wallpaper-layer" />}
      {theme.snow && <SnowLayer />}
      <VpnProvider>
      <div className="shell relative z-[1] flex h-full min-h-0 flex-col text-[var(--ink)]">
            <TitleBar marketOn={marketOn} stats={userStats} />
        <div className="relative flex min-h-0 flex-1">
          {navOpen && (
            <button
              type="button"
              className="absolute inset-0 z-20 bg-[color-mix(in_srgb,#000_40%,transparent)] md:hidden"
              aria-label="Close menu"
              onClick={() => setNavOpen(false)}
            />
          )}
          <div
            className={`absolute inset-y-0 left-0 z-30 transition-transform duration-200 md:static md:z-auto md:translate-x-0 ${layout.sidebar === "right" ? "md:order-last" : ""} ${
              navOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"
            }`}
          >
            <Sidebar
              view={view}
              sessionId={sessionId}
              onView={openView}
              onSearch={() => setPaletteOpen(true)}
              onNavigate={() => setNavOpen(false)}
              onConnect={() => setConnectOpen(true)}
              onAddProject={() => openView("templates")}
              cloudSessions={cloudSessions}
              convoMax={convoMax}
              walletReady={isConnected && !!address}
              listedProjects={listedProjects}
              listedProjectId={listedProjectId}
              onPickProject={(id) => {
                setOpsProjectId(id);
                setProjectId?.(id);
              }}
              opsToken={opsToken}
              onOpsToken={setOpsToken}
              onCreateProject={createOpsProject}
              avatarOn={avatarOn && !milesTasksOn}
              activeChats={activeChats}
              onAvatar={() => requestAvatar()}
              onNewChat={() => startNewChat()}
              onSession={(id, title) => openSession(id, title, title === "Trades" ? "trades" : "chat")}
              onDeleteChat={removeChat}
              onDeleteAllChats={removeAllChats}
              onDeleteProject={removeProject}
            />
          </div>
          <main className="flex min-w-0 flex-1 flex-col">
            <HeaderBar
              view={view}
              sessionTitle={sessionTitle}
              project={activeProject}
              filesOpen={filesOpen}
              filesFresh={!!lastCommit && Date.now() - lastCommit.at < 120000}
              credit={credit}
              address={isConnected ? address : ""}
              marketOn={marketOn}
              onMarket={() => enableMarket(!marketOn)}
              onBilling={() => openView("billing")}
              onClaimGift={claimChristmas}
              claimingGift={claimingGift}
              onMenu={() => {
                setFilesOpen(false);
                setNavOpen((open) => !open);
              }}
              onHelp={() => openView("help")}
              avatarOn={avatarOn && !milesTasksOn}
              onAvatar={() => requestAvatar()}
              onUnlock={() => setUnlockOpen(true)}
              onFiles={() => {
                setNavOpen(false);
                setFilesOpen((open) => !open);
              }}
              onClear={() => {
                const id = sessionId;
                if (address && /^[a-f0-9]{24}$/.test(id || "")) {
                  removeConversation(address, id).catch(() => {});
                  setCloudSessions((prev) => prev.filter((item) => item.id !== id));
                }
                setLocal((prev) => {
                  const next = { ...prev };
                  if (id) delete next[id];
                  return next;
                });
                setDraft("");
                setAttachments([]);
                setUsagePercent(0);
                setView("home");
                setSessionId(null);
                setSessionTitle("New Agent");
                notice("Thread cleared.");
              }}
            />
            {marketsOpen && (
              <MarketTape
                quotes={board.quotes}
                global={board.global}
                fng={board.fng}
                fees={board.fees}
                onOpen={() => openView("markets")}
              />
            )}
            <div className="relative flex min-h-0 flex-1">
              <div className="relative flex min-w-0 flex-1 flex-col">
                {view === "home" && (
                  <HomeView
                    project={activeProject}
                    clockOn={dayTasksEnabled || dayTasksIdle}
                    marketOn={marketOn}
                    onTemplates={() => openView("templates")}
                    onShip={() => setConnectOpen(true)}
                    onShipDemo={() => startTour("ship-demo")}
                    onChip={(chip) => send(chip)}
                    onNotes={() => openView("notes")}
                    onToggleGoal={async (id) => {
                      const row = (dayGoals || []).find((item) => item.id === id);
                      toggleDayGoal?.(id);
                      if (!row || !opsToken || !address) return;
                      try {
                        await updateNote(address, id, { done: !row.done });
                      } catch {
                        /* local toggle still applies */
                      }
                    }}
                    workingNoteId={milesWork?.note?.id || ""}
                    onRunMiles={startMilesNotes}
                    onOpenNoteLink={(item) => {
                      if (item?.conversationId) {
                        setSessionId(item.conversationId);
                        setSessionTitle(item.conversationTitle || "Chat");
                        if (item.projectId) setProjectId(item.projectId);
                        setView("chat");
                        return;
                      }
                      if (item?.projectId) {
                        setProjectId(item.projectId);
                        setView("home");
                      }
                    }}
                  />
                )}
                {view === "chat" && <ChatView sessionId={sessionId} extras={local[sessionId] || []} />}
                {view === "trades" && (
                  <div className="relative flex min-h-0 flex-1 flex-col xl:flex-row">
                    {(local[sessionId] || []).length ? (
                      <ChatView sessionId={sessionId} extras={local[sessionId] || []} />
                    ) : (
                      <TradesIntro onAsk={(text) => send(text)} />
                    )}
                    <TradesView
                      book={book}
                      onBook={saveBook}
                      quotes={board.quotes}
                      updatedAt={board.updatedAt}
                      error={board.error}
                    />
                  </div>
                )}
                {view === "settings" && (
                  <SettingsView
                    key={settingsTab}
                    theme={theme}
                    onTheme={pickTheme}
                    marketOn={marketOn}
                    onMarket={enableMarket}
                    wallpaperId={wallpaperId}
                    onWallpaper={setWallpaperId}
                    initialTab={settingsTab}
                    onLayout={customizeLayout}
                    onPrompt={(text) => {
                      setSessionId(null);
                      setSessionTitle("New Agent");
                      setDraft(text);
                      setView("home");
                    }}
                    onDemo={(kind) => {
                      if (kind === "guide") {
                        setTour(null);
                        setConnectOpen(false);
                        setUnlockOpen(false);
                        setGuideOpen(true);
                        return;
                      }
                      if (kind === "getting-started") {
                        setTour(null);
                        setGuideOpen(false);
                        setUnlockOpen(false);
                        setConnectOpen(true);
                        return;
                      }
                      if (kind === "unlock") {
                        setTour(null);
                        setGuideOpen(false);
                        setConnectOpen(false);
                        setUnlockOpen(true);
                        return;
                      }
                      if (kind === "tour") {
                        startTour();
                        return;
                      }
                      if (String(kind).startsWith("episode:")) {
                        startTour(kind.slice(8));
                      }
                    }}
                  />
                )}
                {view === "automations" && (
                  <AutomationsView hubProjects={listedProjects} activeProjectId={activeProject?.id || ""} onRun={runSavedAutomation} />
                )}
                {view === "reasoning" && <ReasoningView />}
                {view === "ops" && <OpsView token={opsToken} onToken={setOpsToken} />}
                {view === "mail" && <MailView />}
                {view === "notes" && (
                  <NotesView
                    hubProjects={listedProjects}
                    cloudSessions={cloudSessions}
                    records={workerRecords}
                    workingNoteId={milesWork?.note?.id || ""}
                    onRun={startMilesNotes}
                    onOpenChat={(id) => {
                      const row = cloudSessions.find((item) => item.id === id);
                      setSessionId(id);
                      setSessionTitle(row?.title || "Chat");
                      if (row?.projectId) setProjectId(row.projectId);
                      setView("chat");
                    }}
                    onOpenProject={(id) => {
                      setOpsProjectId(id);
                      setView("home");
                    }}
                  />
                )}
                {view === "billing" && (
                  <BillingView credit={credit} token={opsToken} onRefresh={refreshCredits} onClaimGift={claimChristmas} claimingGift={claimingGift} />
                )}
                {view === "quests" && <QuestsView token={opsToken} onRefresh={refreshCredits} />}
                {view === "workspace" && (
                  <WorkspaceView
                    token={opsToken}
                    repos={listedProjects}
                    onSignIn={() => {
                      if (!isConnected || !address) return;
                      signOpsSession(address, (args) => signOpsRef.current(args))
                        .then((session) => {
                          if (session?.token) setOpsToken(session.token);
                        })
                        .catch((error) => notice?.(error.message || "Wallet sign-in was declined."));
                    }}
                  />
                )}
                {view === "markets" && (
                  <MarketsView
                    quotes={board.quotes}
                    global={board.global}
                    fng={board.fng}
                    funding={board.funding}
                    fees={board.fees}
                    event={board.event}
                    updatedAt={board.updatedAt}
                    error={board.error}
                    credit={credit}
                    marketOn={marketOn}
                    book={book}
                    onToggleMode={() => enableMarket(!marketOn)}
                    onAsk={(text) => send(text)}
                    onOpenTrades={() => openView("trades")}
                  />
                )}
                {view === "account" && <AccountView />}
                {view === "updates" && (
                  <BillingView credit={credit} token={opsToken} onRefresh={refreshCredits} onClaimGift={claimChristmas} claimingGift={claimingGift} />
                )}
                {view === "telemetry" && <TelemetryView />}
                {view === "help" && (
                  <HelpView
                    onOpen={openView}
                    onTour={() => startTour()}
                    onEpisode={startTour}
                    onShip={() => setConnectOpen(true)}
                  />
                )}
                {view === "templates" && (
                  <TemplatesView
                    onCreate={async (item) => {
                      const checked = projectFolderName(item.folder);
                      if (checked.error) {
                        notice(checked.error);
                        return;
                      }
                      if (!readOpsSession(address)) {
                        notice("Sign in with the connected wallet. The folder is created on the Hub.");
                        return;
                      }
                      try {
                        await createOpsProject({
                          name: checked.name,
                          about: item.subtitle,
                          files: { ...desktopSeedFiles(checked.name), ...item.files },
                        });
                        setEditorFile("README.md");
                        setDraft(item.goal + " Stack: " + item.stack + ". Dev: " + item.dev);
                      } catch (error) {
                        notice(error.message);
                      }
                    }}
                  />
                )}
                {view === "editor" && (
                  <EditorView
                    project={activeProject}
                    file={editorFile}
                    onFile={setEditorFile}
                    onBack={() => {
                      setView("home");
                      setSessionTitle("New Agent");
                    }}
                  />
                )}
                {showComposer && (
                  <div className={`relative ${layout.composer === "top" ? "order-first" : ""}`}>
                    <div className="flex items-center md:pointer-events-none md:absolute md:inset-y-0 md:left-0 md:z-20 md:items-end md:pb-[18px] md:pl-3.5">
                      <div className="pointer-events-auto">
                        <DayTasksToggle
                          enabled={dayTasksEnabled || (view === "home" && !sessionId && dayTasksIdle)}
                          onChange={(value) => {
                            setDayTasksIdle(false);
                            setDayTasksEnabled(value);
                          }}
                        />
                      </div>
                    </div>
                    <Composer
                    draft={draft}
                    setDraft={setDraft}
                    sending={Boolean(sessionId && activeChats[sessionId])}
                    usagePercent={usagePercent}
                    credit={credit}
                    turns={local[sessionId] || []}
                    sessionTitle={sessionTitle}
                    projectLabel={activeProject?.label || ""}
                    archived={view === "chat" && isArchived(sessionId)}
                    onNewChat={startNewChat}
                    onSend={() => send()}
                    autoPrompt={autoPrompt}
                    onAutoPrompt={() => togglePref?.("autoprompt")}
                    web={webOn}
                    onWeb={() => togglePref?.("web")}
                    attachments={attachments}
                    onAttach={(files) => setAttachments((prev) => [...prev, ...files])}
                    onRemoveAttach={(name) => setAttachments((prev) => prev.filter((file) => file.name !== name))}
                    onFiles={() => setFilesOpen((open) => !open)}
                    marketOn={marketOn}
                    tradesOn={tradesOn}
                    onOpenSettings={() => {
                      setSettingsTab("models");
                      openView("settings");
                    }}
                  />
                  </div>
                )}
              </div>
              {filesOpen && (
                <FilesInspector
                  project={activeProject}
                  lastCommit={lastCommit}
                  onClose={() => setFilesOpen(false)}
                  onOpenFile={(name) => {
                    setFilesOpen(false);
                    setEditorFile(name);
                    setView("editor");
                  }}
                />
              )}
            </div>
            {mobile && (
              <MobileDock
                view={view}
                address={isConnected ? address : ""}
                onNew={() => {
                  setNavOpen(false);
                  startNewChat();
                }}
                onMenu={() => {
                  setFilesOpen(false);
                  setNavOpen((open) => !open);
                }}
                onAccount={() => {
                  setNavOpen(false);
                  openView("account");
                }}
                onId={() => {
                  setNavOpen(false);
                  openView("account");
                }}
              />
            )}
          </main>
        </div>
      </div>
      {milesHello && (
        <MilesGreetingPopup
          payload={milesHello}
          onClose={() => {
            markGreetingShown(address);
            setMilesHello(null);
          }}
          onTalk={() => {
            markGreetingShown(address);
            setMilesHello(null);
            requestAvatar(true);
          }}
          onContinue={() => {
            const left = milesHello.leftOff;
            markGreetingShown(address);
            setMilesHello(null);
            if (!left) return;
            if (left.projectId) setOpsProjectId(left.projectId);
            if (left.mode) setMode?.(left.mode);
            if (left.sessionId) {
              setSessionId(left.sessionId);
              setSessionTitle(left.sessionTitle || "New Agent");
            }
            openView(left.view || "home");
          }}
        />
      )}
      {milesFocus && (
        <MilesSpotlight
          focus={milesFocus}
          onCancel={() => finishMilesName("")}
          onStart={(title) => finishMilesName(title)}
          onGenerate={async () => {
            const note = milesFocus.note;
            const data = await draftNotes(address, {
              kind: "title",
              text: note?.text || "",
              projectLabel: note?.projectLabel || "",
              instructions: note?.plan || "",
            });
            return String(data?.title || "").trim();
          }}
        />
      )}
      {milesWork && !milesHello && !milesFocus && (
        <div className="absolute bottom-24 right-4 z-[70] w-[min(360px,92vw)] md:bottom-8">
          <div className="frost-panel note-rise rounded-2xl border border-[var(--stroke)] p-4 shadow-xl">
            <div className="text-[11px] tracking-[0.2em] text-[var(--faint)]">
              {milesWork.failed
                ? "DAILY TASKS STOPPED"
                : "DAILY TASKS · " + workerLabel(milesWork.note?.worker).toUpperCase() + " · " + milesWork.index + " OF " + milesWork.total}
            </div>
            <div className="mt-1.5 text-[14.5px] leading-5 text-[var(--ink)]">{milesWork.note?.text}</div>
            <div className="mt-1 text-[12px] text-[var(--muted)]">
              {[milesWork.note?.projectLabel, milesWork.note?.conversationTitle].filter(Boolean).join(" · ") || "Unattached"}
            </div>
            <div className="mt-3 flex gap-2">
              {milesWork.failed ? (
                <button
                  type="button"
                  className="h-9 rounded-xl bg-[var(--accent)] px-3 text-[12.5px] text-[var(--bg)]"
                  onClick={() => {
                    if (milesWork.note?.id) milesTried.current.delete(milesWork.note.id);
                    setMilesWork(null);
                    milesQueueRef.current(milesWorkQueue(dayGoalsRef.current));
                  }}
                >
                  Retry
                </button>
              ) : (
                <button
                  type="button"
                  className="h-9 rounded-xl border border-[var(--stroke)] px-3 text-[12.5px]"
                  onClick={() => {
                    milesStop.current = true;
                  }}
                >
                  Stop after this
                </button>
              )}
              <button type="button" className="h-9 px-2 text-[12.5px] text-[var(--muted)]" onClick={() => setMilesWork(null)}>
                Hide
              </button>
            </div>
          </div>
        </div>
      )}
      <AvatarOverlay
        open={avatarOn && !milesTasksOn && !milesWork}
        hidden={!!tour || !!milesHello || milesTasksOn || !!milesWork}
        signedIn={!!opsToken}
        credit={credit}
        onTour={startTour}
        onConnect={() => openLogin()}
        onClose={() => {
          setAvatarOn(false);
          try {
            localStorage.setItem("root-web-avatar-on", "0");
          } catch {
            /* ignore */
          }
        }}
        view={view}
        projectLabel={activeProject?.label || ""}
        workspace={avatarWorkspace}
        onGuide={playAvatarGuide}
      />
      <GuideCursor cursor={guideCursor} />
      <LayoutBar />
      <DockTargets />
      {tour?.classroom && (
        <Classroom
          episodeId={tour.classroom}
          controls={{ openView }}
          onSwitch={(id) => setTour({ classroom: id })}
          onClose={() => {
            setTour(null);
            try {
              const url = new URL(window.location.href);
              if (url.searchParams.has("episode") || url.searchParams.has("scene")) {
                url.searchParams.delete("episode");
                url.searchParams.delete("scene");
                window.history.replaceState({}, "", url.toString());
              }
            } catch {
              /* ignore */
            }
          }}
        />
      )}
      {tour && !tour.classroom && (
        <Tour
          autoplay={tour.auto}
          episode={tour.episode || ""}
          live={{
            isConnected: !!(isConnected && address),
            opsToken,
            projects: listedProjects.map((item) => item.label),
            activeProject: activeProject?.label || "",
            repoCap: repoLimit(address),
            credit,
            sending: Object.keys(activeChats).length > 0,
            lastCommit,
          }}
          controls={{
            setNavOpen,
            setFilesOpen,
            setConnectOpen,
            openView,
            newChat: () => {
              setView("home");
              setSessionId(null);
              setSessionTitle("New Agent");
              setDraft("");
            },
          }}
          onClose={() => {
            setTour(null);
            setNavOpen(false);
            try {
              const url = new URL(window.location.href);
              if (url.searchParams.has("tour")) {
                url.searchParams.delete("tour");
                window.history.replaceState({}, "", url.toString());
              }
            } catch {
              /* ignore */
            }
          }}
        />
      )}
      {hotkeysOpen && (
        <HotkeysOverlay
          onClose={() => setHotkeysOpen(false)}
          onPick={(id) => {
            setHotkeysOpen(false);
            if (id !== "escape" && id !== "hotkeys") runHotkey(id);
          }}
        />
      )}
      {paletteOpen && (
        <CommandPalette
          onClose={() => setPaletteOpen(false)}
          onPick={(id) => {
            setPaletteOpen(false);
            if (id === "hotkeys") {
              setHotkeysOpen(true);
              return;
            }
            if (id === "miles") {
              requestAvatar(true);
              return;
            }
            if (id === "market-mode") {
              enableMarket(!marketOn);
              return;
            }
            if (id.startsWith("theme:")) {
              const next = findTheme(id.slice(6));
              pickTheme(next.id);
              notice?.(next.name + " theme.");
              return;
            }
            if (id.startsWith("wallpaper:")) {
              const next = id.slice(10);
              setWallpaperId(next);
              notice?.(next === "none" ? "Wallpaper off." : "Wallpaper changed.");
              return;
            }
            if (id === "tour") {
              startTour();
              return;
            }
            if (id.startsWith("episode:")) {
              startTour(id.slice(8));
              return;
            }
            if (id === "layout") {
              customizeLayout();
              return;
            }
            if (id === "hamrin" || id === "guide") {
              startTour();
              return;
            }
            if (id === "ship") {
              setConnectOpen(true);
              return;
            }
            if (id === "ship-demo") {
              startTour("ship-demo");
              return;
            }
            if (id === "paper") {
              openView("help");
              return;
            }
            openView(id);
            if (id === "home") {
              setSessionId(null);
              setSessionTitle("New Agent");
            }
          }}
        />
      )}
      {marketAsk && (
        <div className="gate-veil absolute inset-0 z-[80] flex items-center justify-center px-4" onClick={() => setMarketAsk(false)}>
          <div className="gate-card fade-up w-[min(460px,96vw)] p-6" onClick={(event) => event.stopPropagation()}>
            <div className="text-[11px] uppercase tracking-[0.16em] text-[var(--faint)]">Market mode</div>
            <h2 className="mt-2 text-[24px] leading-none tracking-[-0.03em]">Open Markets?</h2>
            <p className="mt-4 text-[13.5px] leading-6 text-[var(--muted)]">
              Markets calls public quote and icon hosts, including Binance, CoinGecko, and jsDelivr. Those hosts see this visitor’s IP address. The page stays off those hosts unless Markets is open.
            </p>
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button type="button" onClick={() => setMarketAsk(false)} className="h-9 rounded-lg border border-[var(--stroke)] px-3 text-[12.5px] hover:bg-[var(--hover)]">
                Cancel
              </button>
              <button type="button" onClick={confirmMarket} className="h-9 rounded-lg bg-[var(--accent)] px-3.5 text-[12.5px] text-[var(--bg)]">
                Open Markets
              </button>
            </div>
          </div>
        </div>
      )}
      <ShipFlow
        open={connectOpen}
        onClose={() => setConnectOpen(false)}
        opsToken={opsToken}
        onOpsToken={setOpsToken}
        onCreateProject={createOpsProject}
        onOpenOps={() => openView("ops")}
        onDemo={() => startTour("ship-demo")}
      />
      <Toast />
      <AchievementToasts
        address={address}
        token={opsToken}
        refreshKey={credit}
        onOpen={() => openView("quests")}
        onClaimed={(item) => {
          notice?.(`+${item.points} points claimed.`);
          refreshCredits();
        }}
      />
      <WalletSync />
      {unlockOpen && <SignupOverlay onClose={() => setUnlockOpen(false)} />}
      {inviteOpen && (
        <InviteGate
          address={address}
          onWalkthrough={() => {
            setInviteOpen(false);
            const resolve = inviteWait.current;
            inviteWait.current = null;
            resolve?.(false);
            startTour();
          }}
          onDone={(opened) => {
            setInviteOpen(false);
            const resolve = inviteWait.current;
            inviteWait.current = null;
            resolve?.(!!opened);
          }}
        />
      )}
      {repoDelete && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/55 p-4" onClick={() => setRepoDelete(null)}>
          <div
            className="frost-panel w-full max-w-md rounded-2xl border border-[var(--stroke)] p-5"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 className="text-[18px]">Delete {repoDelete.label}</h2>
            <p className="mt-2 text-[13px] leading-5 text-[var(--muted)]">
              This removes the repository from the Hub, including its files and history. It cannot be undone.
            </p>
            <ul className="mt-3 list-disc space-y-1 pl-5 text-[13px] text-[var(--muted)]">
              <li>Repository: {repoDelete.label}</li>
              <li>
                {cloudSessions.filter((item) => item.projectId === repoDelete.id).length
                  ? `Chats that go with it: ${cloudSessions.filter((item) => item.projectId === repoDelete.id).map((item) => item.title || "Untitled").join(", ")}`
                  : "No chats are attached to it."}
              </li>
            </ul>
            <label className="mt-4 block text-[12px] text-[var(--faint)]">
              Type {repoDelete.label} to confirm
              <input
                autoFocus
                value={repoTyped}
                onChange={(event) => setRepoTyped(event.target.value)}
                className="mt-1 h-10 w-full rounded-lg border border-[var(--stroke)] bg-[var(--input)] px-3 text-[13px] text-[var(--ink)] outline-none"
              />
            </label>
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" onClick={() => setRepoDelete(null)} className="h-9 rounded-lg px-3 text-[13px] text-[var(--muted)]">
                Cancel
              </button>
              <button
                type="button"
                disabled={repoTyped !== repoDelete.label}
                onClick={confirmRepoDelete}
                className="h-9 rounded-lg bg-[var(--rose,#e07a72)] px-3 text-[13px] text-white disabled:opacity-40"
              >
                Delete repository
              </button>
            </div>
          </div>
        </div>
      )}
      <VpnWarning onTelemetry={() => openView("telemetry")} />
      </VpnProvider>
    </div>
  );
}

function MilesSpotlight({ focus, onStart, onGenerate, onCancel }) {
  const [zoomed, setZoomed] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      requestAnimationFrame(() => setZoomed(true));
    });
    return () => cancelAnimationFrame(frame);
  }, [focus.note?.id]);

  const width = Math.min(520, window.innerWidth - 40);
  const from = focus.from;
  const targetX = (window.innerWidth - width) / 2;
  const targetY = Math.max(72, Math.round(window.innerHeight * 0.2));
  const shown = zoomed || focus.leaving;
  const x = shown ? targetX : from ? from.left : targetX;
  const y = shown ? targetY : from ? from.top : targetY + 36;
  const scale = shown ? 1 : from?.width ? Math.min(1, from.width / width) : 0.92;
  const plan = String(focus.note?.plan || "").trim();
  const where = [focus.note?.projectLabel, focus.freshChat ? "New chat" : focus.note?.conversationTitle]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className={`miles-veil ${zoomed ? "is-on" : ""} ${focus.naming ? "is-naming" : ""} ${focus.leaving ? "is-out" : ""}`} aria-hidden={!focus.naming}>
      <div
        className={`miles-veil-card frost-panel ${focus.naming ? "is-naming" : ""}`}
        style={{ width, transform: `translate3d(${x}px, ${y}px, 0) scale(${scale})`, opacity: focus.leaving ? 0 : 1 }}
      >
        <div className="text-[11px] tracking-[0.22em] text-[var(--faint)]">
          DAILY TASKS · {workerLabel(focus.note?.worker).toUpperCase()} · {focus.index} OF {focus.total}
        </div>
        <div className="mt-2 text-[22px] leading-7 tracking-[-0.02em] text-[var(--ink)]">{focus.note?.text}</div>
        {plan && <div className="mt-3 line-clamp-4 text-[13.5px] leading-5 text-[var(--muted)]">{plan}</div>}
        <div className="mt-4 text-[12px] text-[var(--accent)]">{focus.naming ? "Name this chat to follow it" : where || "New chat"}</div>
        {focus.naming && <MilesNameForm onStart={onStart} onGenerate={onGenerate} onCancel={onCancel} />}
      </div>
    </div>
  );
}

function MilesNameForm({ onStart, onGenerate, onCancel }) {
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <form
      className="pointer-events-auto mt-4"
      onSubmit={(event) => {
        event.preventDefault();
        const title = value.trim();
        if (!title || busy) return;
        onStart?.(title);
      }}
    >
      <input
        autoFocus
        value={value}
        onChange={(event) => setValue(event.target.value.slice(0, 60))}
        placeholder="Chat name"
        className="h-11 w-full rounded-xl border border-[var(--stroke)] bg-[var(--input)] px-3 text-[14px] outline-none"
      />
      {error && <div className="mt-2 text-[12px] text-[var(--muted)]">{error}</div>}
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setError("");
            try {
              const title = await onGenerate?.();
              if (title) setValue(String(title).slice(0, 60));
              else setError("Hamrin did not return a name.");
            } catch (err) {
              setError(err?.message || "Could not generate a name.");
            } finally {
              setBusy(false);
            }
          }}
          className="h-9 rounded-xl border border-[var(--stroke)] px-3 text-[12.5px]"
        >
          {busy ? "Writing…" : "Generate"}
        </button>
        <button
          type="submit"
          disabled={!value.trim() || busy}
          className="h-9 rounded-xl bg-[var(--accent)] px-3 text-[12.5px] text-[var(--bg)] disabled:opacity-40"
        >
          Start
        </button>
        <button type="button" onClick={() => onCancel?.()} className="h-9 px-2 text-[12.5px] text-[var(--muted)]">
          Cancel
        </button>
      </div>
    </form>
  );
}
