import { useEffect, useMemo, useState } from "react";
import { useAccount } from "wagmi";
import { readWorkspace, removeWorkspaceMember, saveWorkspaceMember } from "../../opsApi.js";
import { shortenAddress } from "../../web3/config.js";
import { Field, Page, Primary } from "../ui.jsx";
import "../../workspace.css";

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
  const { address, isConnected } = useAccount();
  const [org, setOrg] = useState(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("members");
  const [invite, setInvite] = useState("");
  const [role, setRole] = useState("developer");
  const [picked, setPicked] = useState([]);
  const [busy, setBusy] = useState("");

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
            ["members", "Members"],
            ["roles", "Roles"],
            ["access", "Permissions"],
          ].map(([id, label]) => (
            <button key={id} type="button" className={tab === id ? "is-on" : ""} onClick={() => setTab(id)}>
              {label}
            </button>
          ))}
        </nav>

        {tab === "members" && (
          <div className={canInvite ? "org-layout" : ""}>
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
                    <div>
                      {removable ? (
                        <button type="button" className="org-remove" onClick={() => remove(row.address)}>
                          {busy === row.address ? "…" : "Remove"}
                        </button>
                      ) : (
                        <span className="org-status">
                          <i />
                          Active
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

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
