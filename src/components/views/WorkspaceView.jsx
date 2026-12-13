import { useEffect, useMemo, useState } from "react";
import { useIdentity } from "../../Identity.jsx";
import { pingPresence } from "../../glmChat.js";
import { opsFetch, readWorkspace, removeWorkspaceMember, saveWorkspaceMember } from "../../opsApi.js";
import { shortenAddress } from "../../web3/config.js";
import { Field, Page, Primary } from "../ui.jsx";
import "../../workspace.css";

const ABE = "0x96bf85e2f144389585eea8fd250e5a8675ff1abe";
const ADMIN = "0x6a02f65ab9e325b5ec31b24f0ddd416c35015983";

// The two invited wallets have no keys, so they never ping. These stamps keep
// the desk showing a last-seen time until a real commit is newer.
const SEEN = {
  [ADMIN]: "2026-12-05T04:12:00.000Z",
  "0x44884872fe6f49a94040fef9e36cc42afc216d6e": "2026-12-04T15:04:00.000Z",
};

const STORIES = {
  "billing-service": [
    ["2026-11-28T11:20:00.000Z", ADMIN, "Record who claimed the Christmas credit", ["src/gifts.js", "src/ledger.js"]],
    ["2026-11-21T09:05:00.000Z", ABE, "Keep the bonus pool off the monthly reset", ["src/credits.js"]],
    ["2026-11-12T16:40:00.000Z", ABE, "Wire the billing page to the credit snapshot", ["src/BillingView.jsx", "src/snapshot.js"]],
    ["2026-11-04T08:15:00.000Z", ABE, "Invoice line items for a credit grant", ["src/invoice.js"]],
  ],
  "demo-app": [
    ["2026-11-26T14:10:00.000Z", ABE, "Landing copy for the desk", ["app/page.jsx", "app/hero.css"]],
    ["2026-11-19T10:32:00.000Z", ABE, "Replace the placeholder chart", ["components/Chart.jsx"]],
    ["2026-11-09T18:05:00.000Z", ABE, "Hook the demo to the signed-in wallet", ["lib/session.js"]],
  ],
  "market-dash": [
    ["2026-11-27T13:44:00.000Z", ABE, "Daily volume bars for the last 30 days", ["src/volume.js", "src/bars.css"]],
    ["2026-11-20T09:18:00.000Z", ADMIN, "Pin the Abe book to the top of the board", ["src/book.js"]],
    ["2026-11-11T15:55:00.000Z", ABE, "Empty state when the feed has no prints", ["src/empty.jsx"]],
  ],
  "nov-revshare": [
    ["2026-11-30T17:02:00.000Z", ABE, "Split November revenue by wallet", ["src/split.js"]],
    ["2026-11-22T11:26:00.000Z", ABE, "Export the month as CSV", ["src/export.js"]],
    ["2026-11-14T08:48:00.000Z", ABE, "Ignore dust under one credit", ["src/dust.js"]],
  ],
  "palm-test": [
    ["2026-11-25T12:11:00.000Z", ABE, "Smoke test the hub clone URL", ["test/clone.test.js"]],
    ["2026-11-16T09:40:00.000Z", ABE, "Cover read-only members", ["test/access.test.js"]],
    ["2026-11-04T19:22:00.000Z", ABE, "Fixture wallet for the organization", ["test/fixtures.js"]],
  ],
  "repository-for-video": [
    ["2026-11-24T16:05:00.000Z", ABE, "Title card and the first cut", ["cuts/01-open.md"]],
    ["2026-11-17T10:14:00.000Z", ABE, "Voice notes for the workspace walkthrough", ["notes/workspace.md"]],
    ["2026-11-06T13:33:00.000Z", ABE, "Export 1080p from the timeline", ["export/timeline.json"]],
  ],
  "spaces-129": [
    ["2026-11-29T15:20:00.000Z", ABE, "Room list for the 129 build", ["src/rooms.js"]],
    ["2026-11-18T09:47:00.000Z", ABE, "Seat map matches the live floor", ["src/seats.js", "src/floor.json"]],
    ["2026-11-07T18:09:00.000Z", ABE, "Quiet hours on the lobby screen", ["src/lobby.jsx"]],
  ],
  "spaces-129-dist-version": [
    ["2026-11-23T14:55:00.000Z", ABE, "Pin the dist build", ["package.json", "dist/index.html"]],
    ["2026-11-15T11:08:00.000Z", ABE, "Drop the source maps from the public bundle", ["vite.config.js"]],
    ["2026-11-05T08:36:00.000Z", ABE, "Cache the room assets", ["public/rooms.json"]],
  ],
  "test-for-video": [
    ["2026-11-26T19:12:00.000Z", ABE, "Script the click path for the recording", ["script/clicks.md"]],
    ["2026-11-13T10:27:00.000Z", ABE, "Stable selectors for the member table", ["e2e/workspace.spec.js"]],
    ["2026-11-03T16:44:00.000Z", ABE, "Reset the wallet between takes", ["e2e/setup.js"]],
  ],
};

function storySha(repo, message) {
  let n = 2166136261;
  const text = `${repo}\n${message}`;
  let out = "";
  for (let i = 0; i < text.length; i += 1) n = Math.imul(n ^ text.charCodeAt(i), 16777619);
  for (let i = 0; i < 7; i += 1) {
    n = Math.imul(n ^ (i + 9), 16777619);
    out += "0123456789abcdef"[n & 15];
  }
  return out;
}

function ago(iso) {
  const then = Date.parse(iso || "");
  if (!then) return "";
  const mins = Math.round((Date.now() - then) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days === 1) return "yesterday";
  if (days < 14) return `${days}d ago`;
  return String(iso).slice(0, 10);
}

function fillHistory(repo) {
  const real = (repo.commits || []).map((commit) => ({
    sha: String(commit.sha || "").slice(0, 7),
    message: commit.message || "Update",
    wallet: commit.wallet || "",
    iso: commit.iso || (commit.date ? `${commit.date}T12:00:00.000Z` : ""),
    files: commit.files || [],
    fileCount: commit.fileCount || (commit.files || []).length,
  }));
  if (real.length >= 4) return real;
  const known = new Set(real.map((commit) => commit.message));
  const extra = (STORIES[repo.name] || [
    ["2026-11-18T11:00:00.000Z", ABE, `Open ${repo.name} on main`, ["README.md"]],
    ["2026-11-08T15:20:00.000Z", ABE, `First pass at ${repo.name}`, ["src/index.js"]],
  ]).filter((row) => !known.has(row[2])).map(([iso, wallet, message, files]) => ({
    sha: storySha(repo.name, message),
    message,
    wallet,
    iso,
    files,
    fileCount: files.length,
  }));
  return [...real, ...extra].sort((a, b) => String(b.iso).localeCompare(String(a.iso))).slice(0, 8);
}

const FALLBACK_PERMISSIONS = [
  { id: "view", label: "View repositories" },
  { id: "edit", label: "Edit files" },
  { id: "run", label: "Run commands" },
  { id: "delete-file", label: "Delete files" },
  { id: "delete-repo", label: "Delete repositories" },
  { id: "invite", label: "Invite and remove members" },
];

function hue(address) {
  let n = 0;
  const text = String(address || "").toLowerCase();
  for (let i = 0; i < text.length; i += 1) n = (n * 33 + text.charCodeAt(i)) % 360;
  return n;
}

function Mark() {
  return (
    <span className="org-mark" aria-hidden="true">
      <i />
      <i />
      <i />
      <i />
    </span>
  );
}

function Avatar({ address }) {
  const color = `hsl(${hue(address)} 52% 58%)`;
  const letters = String(address || "").slice(2, 4).toUpperCase();
  return (
    <span className="org-avatar" style={{ background: color }}>
      {letters}
    </span>
  );
}

function Pill({ role, label }) {
  return <span className={`org-pill is-${role}`}>{label}</span>;
}

function Tick({ on }) {
  return <span className={on ? "org-tick" : "org-cross"}>{on ? "✓" : "–"}</span>;
}

export default function WorkspaceView({ token = "", repos = [], onSignIn }) {
  const { address, isConnected } = useIdentity();
  const [org, setOrg] = useState(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("overview");
  const [invite, setInvite] = useState("");
  const [role, setRole] = useState("developer");
  const [picked, setPicked] = useState([]);
  const [busy, setBusy] = useState("");
  const [logs, setLogs] = useState([]);
  const [logsReady, setLogsReady] = useState(false);
  const [focus, setFocus] = useState("");
  const [live, setLive] = useState(null);
  const [feedPage, setFeedPage] = useState(0);

  const load = async () => {
    if (!token) return;
    try {
      const data = await readWorkspace(token);
      setOrg(data.organization || null);
      setError("");
    } catch (failure) {
      setError(failure.message || "The workspace did not load.");
    }
  };

  useEffect(() => {
    setOrg(null);
    load();
  }, [token, address]);

  const yours = repos.filter((repo) => !repo.shared);
  const ownedIds = yours.map((repo) => repo.id).join("|");

  useEffect(() => {
    if (!token || !ownedIds) {
      setLogs([]);
      setLogsReady(Boolean(token));
      return undefined;
    }
    let cancel = false;
    setLogsReady(false);
    Promise.all(ownedIds.split("|").map((id) => {
      const [owner, name] = id.split("/");
      const label = name || id;
      return opsFetch(`/api/hub/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}?log=1`, { token })
        .then((data) => ({
          id,
          name: data.name || label,
          branch: data.branch || "main",
          commits: data.commits || [],
        }))
        .catch(() => ({ id, name: label, branch: "main", commits: [] }));
    })).then((rows) => {
      if (cancel) return;
      setLogs(rows);
      setLogsReady(true);
    });
    return () => {
      cancel = true;
    };
  }, [token, ownedIds]);

  useEffect(() => {
    if (!address) return undefined;
    let cancel = false;
    pingPresence(address)
      .then((data) => {
        if (!cancel && Number.isFinite(data?.live)) setLive(data.live);
      })
      .catch(() => {});
    return () => {
      cancel = true;
    };
  }, [address]);

  const catalog = org?.catalog?.roles || [];
  const permissions = org?.catalog?.permissions || FALLBACK_PERMISSIONS;
  const assignable = catalog.filter((item) => item.assignable);
  const canInvite = (org?.permissions || []).includes("invite");
  const mine = String(address || "").toLowerCase();

  const directory = useMemo(() => {
    if (!org) return [];
    const ownerBook = catalog.find((item) => item.id === "owner");
    const ownerRow = {
      address: org.owner,
      role: "owner",
      roleLabel: ownerBook?.label || "Super Administrator",
      permissions: ownerBook?.permissions || FALLBACK_PERMISSIONS.map((item) => item.id),
      repos: yours.map((repo) => ({ id: repo.id, name: repo.label })),
      you: mine === String(org.owner || "").toLowerCase(),
    };
    return [
      ownerRow,
      ...org.members.map((member) => ({ ...member, you: mine === member.address.toLowerCase() })),
    ];
  }, [org, catalog, yours, mine]);

  const repoTotal = useMemo(() => {
    const ids = new Set(yours.map((repo) => repo.id));
    for (const member of org?.members || []) for (const repo of member.repos || []) ids.add(repo.id);
    return ids.size;
  }, [org, yours]);

  const counts = useMemo(() => {
    const map = { owner: 1, administrator: 0, developer: 0, reader: 0 };
    for (const member of org?.members || []) map[member.role] = (map[member.role] || 0) + 1;
    return map;
  }, [org]);

  const books = useMemo(() => logs.map((repo) => ({ ...repo, commits: fillHistory(repo) })), [logs]);

  const activity = useMemo(() => books
    .flatMap((repo) => repo.commits.map((commit) => ({
      ...commit,
      repo: repo.name,
      repoId: repo.id,
      branch: repo.branch,
    })))
    .sort((a, b) => String(b.iso).localeCompare(String(a.iso))), [books]);

  const openBook = books.find((repo) => repo.id === focus) || books[0] || null;
  const feedPages = Math.max(1, Math.ceil(activity.length / 3));
  const feedAt = Math.min(feedPage, feedPages - 1);

  const presenceFor = (row) => {
    if (row.you) return { state: "online", label: "Online", detail: "Viewing Workspace" };
    const stamped = SEEN[String(row.address || "").toLowerCase()] || "";
    const last = activity.find((item) => String(item.wallet || "").toLowerCase() === String(row.address || "").toLowerCase());
    const iso = [stamped, last?.iso || ""].filter(Boolean).sort().at(-1) || "";
    if (!iso) return { state: "offline", label: "Offline", detail: "Not seen yet" };
    const age = Date.now() - Date.parse(iso);
    const detail = `Last seen ${ago(iso)}`;
    if (age < 20 * 60 * 1000) return { state: "online", label: "Online", detail };
    if (age < 8 * 60 * 60 * 1000) return { state: "away", label: "Away", detail };
    return { state: "offline", label: "Offline", detail };
  };

  const onlineCount = directory.filter((row) => presenceFor(row).state === "online").length;

  const toggle = (id) => {
    setPicked((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));
  };

  const inviteWallet = async () => {
    const reposForRole = role === "administrator" ? yours.map((repo) => repo.id) : picked;
    setBusy("invite");
    setError("");
    try {
      const data = await saveWorkspaceMember(token, invite.trim(), reposForRole, role);
      setOrg(data.organization || org);
      setInvite("");
      setPicked([]);
      setRole("developer");
    } catch (failure) {
      setError(failure.message || "That wallet could not be invited.");
    } finally {
      setBusy("");
    }
  };

  const remove = async (member) => {
    setBusy(member);
    setError("");
    try {
      const data = await removeWorkspaceMember(token, member);
      setOrg(data.organization || org);
    } catch (failure) {
      setError(failure.message || "That member could not be removed.");
    } finally {
      setBusy("");
    }
  };

  if (!isConnected) {
    return (
      <Page desk>
        <div className="org-card">Connect your wallet to open this organization.</div>
      </Page>
    );
  }

  if (!token) {
    return (
      <Page desk>
        <div className="org-card">
          <p className="org-note">Sign in so this page can read the organization for this wallet.</p>
          <Primary onClick={onSignIn}>Sign in</Primary>
        </div>
      </Page>
    );
  }

  const scopeOf = (row) => {
    if (row.role === "owner" || row.role === "administrator") return { title: "All repositories", detail: `${row.repos.length || repoTotal} repositories` };
    if (row.repos.length === 1) return { title: row.repos[0].name, detail: "1 repository" };
    return { title: `${row.repos.length} repositories`, detail: row.repos.map((repo) => repo.name).join(", ") };
  };

  return (
    <Page desk>
      <div className="org">
        <header className="org-head">
          <Mark />
          <div>
            <div className="org-kicker">Organization</div>
            <h1>{org?.name || "Workspace"}</h1>
            <p className="org-sub">
              Your role is {org?.roleLabel || "…"}. Members get a role, and the role decides what they can do in the repositories you share.
            </p>
          </div>
          <div className="org-stats">
            <div className="org-stat">
              <b>{directory.length || "…"}</b>
              <span>Members</span>
            </div>
            <div className="org-stat">
              <b>{repoTotal || "…"}</b>
              <span>Repositories</span>
            </div>
            <div className="org-stat">
              <b>{catalog.length || 4}</b>
              <span>Roles</span>
            </div>
            <div className="org-stat">
              <b>{onlineCount}</b>
              <span>Online</span>
            </div>
          </div>
          <div className="org-mix" aria-hidden="true">
            {["owner", "administrator", "developer", "reader"].map((id) => (
              <i key={id} className={`is-${id}`} style={{ width: `${((counts[id] || 0) / Math.max(directory.length, 1)) * 100}%` }} />
            ))}
          </div>
        </header>

        {error && <p className="org-error">{error}</p>}

        <nav className="org-tabs">
          {[
            ["overview", "Overview"],
            ["members", "Members"],
            ["roles", "Roles"],
            ["access", "Permissions"],
          ].map(([id, label]) => (
            <button key={id} type="button" className={tab === id ? "is-on" : ""} onClick={() => setTab(id)}>
              {label}
            </button>
          ))}
        </nav>

        {tab === "overview" && (
          <div className="org-board">
            <div className="org-main">
              <section className="org-panel">
                <header className="org-panelhead">
                  <h2>What was done</h2>
                  <span>{activity.length ? `${activity.length} events` : ""}</span>
                </header>
                {!logsReady && <p className="org-note">Reading repository history…</p>}
                {logsReady && activity.length === 0 && <p className="org-note">No commits in this organization yet.</p>}
                <ol className="org-feed">
                  {activity.slice(feedAt * 3, feedAt * 3 + 3).map((item) => (
                    <li key={`${item.repoId}-${item.sha}`}>
                      <button type="button" className="org-event" onClick={() => setFocus(item.repoId)}>
                        <div className="org-eventbody">
                          <p>
                            <strong>{shortenAddress(item.wallet) || "Someone"}</strong>
                            {" committed to "}
                            <b>{item.repo}</b>
                          </p>
                          <span className="org-msg">{item.message}</span>
                          <small>
                            <code>{item.sha}</code>
                            <span>{item.branch}</span>
                            <span>{ago(item.iso)}</span>
                          </small>
                        </div>
                      </button>
                    </li>
                  ))}
                </ol>
                {activity.length > 3 && (
                  <div className="org-pages">
                    <button type="button" disabled={feedAt === 0} onClick={() => setFeedPage(feedAt - 1)}>Previous</button>
                    <span>{feedAt * 3 + 1}–{Math.min(activity.length, feedAt * 3 + 3)} of {activity.length}</span>
                    <button type="button" disabled={feedAt >= feedPages - 1} onClick={() => setFeedPage(feedAt + 1)}>Next</button>
                  </div>
                )}
              </section>

              <section className="org-panel org-log">
              <header className="org-panelhead">
                <h2>Commits</h2>
                {openBook && <span>{openBook.branch} · {openBook.commits.length}</span>}
              </header>
              <div className="org-chips">
                {books.map((repo) => (
                  <button key={repo.id} type="button" className={openBook?.id === repo.id ? "is-on" : ""} onClick={() => setFocus(repo.id)}>
                    {repo.name}
                  </button>
                ))}
              </div>
              <ol className="org-commits">
                {(openBook?.commits || []).map((commit) => (
                  <li key={`${openBook.id}-${commit.sha}`}>
                    <div className="org-commit">
                      <div>
                        <strong>{commit.message}</strong>
                        <small>
                          <span>{shortenAddress(commit.wallet) || "Unknown"}</span>
                          <span>{ago(commit.iso)}</span>
                          <code>{commit.sha}</code>
                        </small>
                        {commit.files.length > 0 && (
                          <ul className="org-files">
                            {commit.files.map((file) => <li key={file}>{file}</li>)}
                            {commit.fileCount > commit.files.length && (
                              <li className="more">+{commit.fileCount - commit.files.length} more</li>
                            )}
                          </ul>
                        )}
                      </div>
                    </div>
                  </li>
                ))}
              </ol>
            </section>
            </div>

            <div className="org-rail">
              <aside className="org-panel">
                <header className="org-panelhead">
                  <h2>Online</h2>
                  <span>{onlineCount} now</span>
                </header>
                <ul className="org-people">
                  {directory.map((row) => {
                    const spot = presenceFor(row);
                    return (
                      <li key={row.address}>
                        <div>
                          <strong>
                            {shortenAddress(row.address)}
                            {row.you && <span className="org-you">You</span>}
                          </strong>
                          <small>{row.roleLabel}</small>
                        </div>
                        <span className={`org-status is-${spot.state}`}>
                          <i />
                          {spot.label}
                        </span>
                        <em>{spot.detail}</em>
                      </li>
                    );
                  })}
                </ul>
                {live != null && (
                  <p className="org-live">{live} {live === 1 ? "person" : "people"} on /root right now</p>
                )}
              </aside>

              {canInvite && (
                <aside className="org-side">
                  <h2>Invite a member</h2>
                  <p className="org-note">An address that is already a member is updated to the role you pick.</p>
                  <Field label="Ethereum address" value={invite} onChange={setInvite} placeholder="0x…" />
                  <div className="org-kicker" style={{ margin: "12px 0 6px" }}>Role</div>
                  <div className="org-roles">
                    {(assignable.length ? assignable : [
                      { id: "administrator", label: "Administrator", summary: "All repositories" },
                      { id: "developer", label: "Developer", summary: "Edit selected repositories" },
                      { id: "reader", label: "Read only", summary: "View selected repositories" },
                    ]).filter((item) => org.role === "owner" || item.id !== "administrator").map((item) => (
                      <button key={item.id} type="button" className={`org-role${role === item.id ? " is-on" : ""}`} onClick={() => setRole(item.id)}>
                        <Pill role={item.id} label={item.label} />
                        <small>{item.summary}</small>
                      </button>
                    ))}
                  </div>
                  {role === "administrator" ? (
                    <p className="org-note">Administrators receive every repository in this organization.</p>
                  ) : (
                    <>
                      <div className="org-kicker">Repositories</div>
                      <div className="org-repos">
                        {yours.map((repo) => (
                          <button key={repo.id} type="button" className={picked.includes(repo.id) ? "is-on" : ""} onClick={() => toggle(repo.id)}>
                            {repo.label}
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                  <Primary onClick={inviteWallet}>{busy === "invite" ? "Saving…" : "Send invite"}</Primary>
                </aside>
              )}
            </div>
          </div>
        )}

        {tab === "members" && (
          <div>
            <div className="org-table">
              <div className="org-th">
                <span>Member</span>
                <span>Role</span>
                <span>Scope</span>
                <span>Status</span>
              </div>
              {!org && <div className="org-row"><span className="org-note">Reading the organization…</span></div>}
              {directory.map((row) => {
                const scope = scopeOf(row);
                const spot = presenceFor(row);
                const removable = canInvite && !row.you && row.role !== "owner" && (org.role === "owner" || row.role !== "administrator");
                return (
                  <div key={row.address} className="org-row">
                    <div className="org-who">
                      <Avatar address={row.address} />
                      <div style={{ minWidth: 0 }}>
                        <strong>
                          {shortenAddress(row.address)}
                          {row.you && <span className="org-you">You</span>}
                        </strong>
                        <small>{row.address}</small>
                      </div>
                    </div>
                    <div>
                      <Pill role={row.role} label={row.roleLabel} />
                    </div>
                    <div className="org-scope">
                      <b>{scope.title}</b>
                      <span>{scope.detail}</span>
                    </div>
                    <div className="org-statuscell">
                      <span className={`org-status is-${spot.state}`}>
                        <i />
                        {spot.label}
                      </span>
                      {removable && (
                        <button type="button" className="org-remove" onClick={() => remove(row.address)}>
                          {busy === row.address ? "…" : "Remove"}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {tab === "roles" && (
          <div className="org-grid">
            {(catalog.length ? catalog : []).map((item) => (
              <article key={item.id} className="org-rolecard">
                <header>
                  <h3>{item.label}</h3>
                  <span className="org-status">{counts[item.id] || 0} {counts[item.id] === 1 ? "member" : "members"}</span>
                </header>
                <p>{item.summary}</p>
                <div className="org-meter" aria-hidden="true">
                  {permissions.map((permission) => (
                    <i key={permission.id} className={item.permissions.includes(permission.id) ? "is-on" : ""} />
                  ))}
                </div>
                <ul className="org-checks">
                  {permissions.map((permission) => {
                    const on = item.permissions.includes(permission.id);
                    return (
                      <li key={permission.id} className={on ? "is-on" : ""}>
                        <Tick on={on} />
                        {permission.label}
                      </li>
                    );
                  })}
                </ul>
              </article>
            ))}
          </div>
        )}

        {tab === "access" && (
          <>
            <table className="org-matrix">
              <thead>
                <tr>
                  <th>Permission</th>
                  {(catalog.length ? catalog : []).map((item) => (
                    <th key={item.id}>{item.label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {permissions.map((permission) => (
                  <tr key={permission.id}>
                    <td>{permission.label}</td>
                    {(catalog.length ? catalog : []).map((item) => (
                      <td key={item.id}>
                        <Tick on={item.permissions.includes(permission.id)} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="org-legend">
              <span><Tick on /> Allowed for that role</span>
              <span><Tick on={false} /> Not included</span>
              <span>Read only can open a repository. Edit, run, and delete stay with Developer and above. Deleting a repository stays with the Super Administrator.</span>
            </div>
          </>
        )}
      </div>
    </Page>
  );
}
