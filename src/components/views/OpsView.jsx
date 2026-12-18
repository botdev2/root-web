import { useCallback, useEffect, useState } from "react";
import { useIdentity } from "../../Identity.jsx";
import { useAppState } from "../../AppState.jsx";
import {
  OPS_LINKS,
  acceptOpsSession,
  hubCloneUrl,
  hubRepoUrl,
  opsFetch,
  reposForWallet,
  signOpsSession,
  writeOpsSession,
} from "../../opsApi.js";
import { shortenAddress } from "../../web3/config.js";
import { clearCache, readCache, sameData, writeCache } from "../../opsCache.js";
import { Card, Field, Ghost, Page, Primary, Row, Section, Skeleton } from "../ui.jsx";
import EnrollSecret from "../EnrollSecret.jsx";

const POLL_MS = 15000;

const PACKS = [
  { id: "nixpacks", label: "Nixpacks" },
  { id: "dockerfile", label: "Dockerfile" },
  { id: "static", label: "Static" },
  { id: "dist", label: "Dist folder" },
];

export default function OpsView({ token: boundToken = "", onToken }) {
  const { notice } = useAppState();
  const { address, isConnected, signMessageAsync, openLogin } = useIdentity();
  const [token, setToken] = useState(boundToken);
  const [health, setHealth] = useState(() => readCache("public", "health"));
  const [apps, setApps] = useState(() => readCache(address, "apps") || []);
  const [orders, setOrders] = useState(() => readCache(address, "orders") || []);
  const [repos, setRepos] = useState(() => readCache(address, "repos") || []);
  const [billing, setBilling] = useState(() => readCache(address, "billing"));
  // A list counts as loaded once it has been read from the cache or from Ops.
  const [loaded, setLoaded] = useState(() => ({
    apps: !!readCache(address, "apps"),
    orders: !!readCache(address, "orders"),
    repos: !!readCache(address, "repos"),
    billing: !!readCache(address, "billing"),
  }));
  const [accountError, setAccountError] = useState("");
  const [step, setStep] = useState(null);
  const [code, setCode] = useState("");
  const [signing, setSigning] = useState(false);
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState(null);
  const [searching, setSearching] = useState(false);
  const [name, setName] = useState("");
  const [repository, setRepository] = useState("");
  const [branch, setBranch] = useState("main");
  const [pack, setPack] = useState("nixpacks");
  const [githubToken, setGithubToken] = useState("");
  const [githubSent, setGithubSent] = useState(false);
  const [githubRepos, setGithubRepos] = useState([]);
  const [publishing, setPublishing] = useState(false);
  const [openSite, setOpenSite] = useState("");
  const [hubRepo, setHubRepo] = useState("");
  const [hubPack, setHubPack] = useState("nixpacks");

  const loadPublic = useCallback(async () => {
    try {
      const next = await opsFetch("/api/health");
      setHealth((prev) => (sameData(prev, next) ? prev : next));
      writeCache("public", "health", next);
    } catch (error) {
      setHealth((prev) => prev || { ok: false, error: error.message });
    }
  }, []);

  const loadAccount = useCallback(async (session) => {
    if (!session) {
      setLoaded({ apps: false, orders: false, repos: false, billing: false });
      return;
    }
    // Each list lands on its own, so a slow one never holds the others back.
    const pull = async (name, path, take, set) => {
      try {
        const data = await opsFetch(path, { token: session });
        const next = take(data);
        if (next === undefined) return;
        set((prev) => (sameData(prev, next) ? prev : next));
        writeCache(address, name, next);
        setLoaded((prev) => (prev[name] ? prev : { ...prev, [name]: true }));
        setAccountError("");
      } catch (error) {
        if (error.status === 401) {
          writeOpsSession("", "");
          setToken("");
          onToken?.("");
          setAccountError("The Ops session expired. Sign in again.");
          return;
        }
        setAccountError(error.message);
      }
    };
    await Promise.all([
      pull("apps", "/api/apps", (data) => data.apps || [], setApps),
      pull("orders", "/api/domains/orders", (data) => data.orders || [], setOrders),
      pull("repos", "/api/hub/repos", (data) => (address ? reposForWallet(data.repos, address) : undefined), setRepos),
      pull("billing", "/api/billing", (data) => data, setBilling),
    ]);
  }, [address, onToken]);

  useEffect(() => {
    setToken(boundToken || "");
  }, [boundToken]);

  useEffect(() => {
    loadPublic();
    const timer = setInterval(() => {
      if (!document.hidden) loadPublic();
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [loadPublic]);

  useEffect(() => {
    loadAccount(token);
    if (!token) return undefined;
    const timer = setInterval(() => {
      if (!document.hidden) loadAccount(token);
    }, POLL_MS);
    const wake = () => {
      if (!document.hidden) loadAccount(token);
    };
    document.addEventListener("visibilitychange", wake);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", wake);
    };
  }, [token, loadAccount]);

  const signIn = async () => {
    if (!address) {
      openLogin();
      return;
    }
    setSigning(true);
    setAccountError("");
    try {
      const next = await signOpsSession(address, signMessageAsync);
      if (next?.challenge) {
        const rest = { ...next };
        delete rest.otpauth;
        setStep(rest);
        setCode("");
        notice(next.step === "enroll" ? "Add the Ops authenticator, then enter the code." : "Enter the Ops authenticator code.");
        return;
      }
      setToken(next.token);
      onToken?.(next.token);
      setStep(null);
      notice("Signed in to Ops.");
    } catch (error) {
      setAccountError(error.message);
    } finally {
      setSigning(false);
    }
  };

  const submitCode = async () => {
    if (!step?.challenge) return;
    setSigning(true);
    setAccountError("");
    try {
      const session = await opsFetch("/api/auth/factor", {
        method: "POST",
        body: { challenge: step.challenge, code: code.trim() },
      });
      const bound = await acceptOpsSession(address, session);
      setToken(bound);
      onToken?.(bound);
      setStep(null);
      setCode("");
      notice("Signed in to Ops.");
    } catch (error) {
      setAccountError(error.message);
    } finally {
      setSigning(false);
    }
  };

  const signOut = () => {
    clearCache(address);
    writeOpsSession("", "");
    setToken("");
    onToken?.("");
    setStep(null);
    setGithubToken("");
    setGithubSent(false);
    setGithubRepos([]);
    notice("Signed out of Ops on this page.");
  };

  const runSearch = async () => {
    const q = query.trim();
    if (q.length < 2) {
      notice("Type at least two characters.");
      return;
    }
    setSearching(true);
    try {
      setSearch(await opsFetch(`/api/domains/search?q=${encodeURIComponent(q)}`));
    } catch (error) {
      setAccountError(error.message);
    } finally {
      setSearching(false);
    }
  };

  const readGithub = async () => {
    if (!token) {
      notice("Sign in to Ops first.");
      return;
    }
    const github = githubToken.trim();
    if (!github) {
      notice("Paste a GitHub token first.");
      return;
    }
    setGithubToken("");
    setGithubSent(true);
    setPublishing(true);
    try {
      const data = await opsFetch("/api/github/repos", { token, method: "POST", body: { token: github } });
      setGithubRepos(data.repos || []);
      notice(`${(data.repos || []).length} repositories visible to that token.`);
    } catch (error) {
      setAccountError(error.message);
    } finally {
      setPublishing(false);
    }
  };

  const publish = async () => {
    if (!token) {
      notice("Sign in to Ops first.");
      return;
    }
    const label = name.trim();
    if (label.length < 2) {
      notice("Name the site with at least 2 characters.");
      return;
    }
    const github = githubToken.trim();
    if (!github) {
      notice("Paste a GitHub token first.");
      return;
    }
    setGithubToken("");
    setGithubSent(true);
    setPublishing(true);
    setAccountError("");
    try {
      const data = await opsFetch("/api/apps", {
        token,
        method: "POST",
        body: {
          source: "github",
          name: label,
          repository: repository.trim(),
          branch: branch.trim() || "main",
          port: pack === "dist" ? "80" : "3000",
          buildPack: pack,
          token: github,
          autoDeploy: true,
        },
      });
      setName("");
      setRepository("");
      notice(data.app?.url ? `Build started. It will be at ${data.app.url}` : "Build started.");
      await loadAccount(token);
    } catch (error) {
      setAccountError(error.message);
    } finally {
      setPublishing(false);
    }
  };

  const redeploy = async (site) => {
    setAccountError("");
    try {
      await opsFetch(`/api/apps/${site.id}/redeploy`, { token, method: "POST" });
      notice(`${site.name} is publishing again.`);
      await loadAccount(token);
    } catch (error) {
      setAccountError(error.message);
    }
  };

  const publishHub = async () => {
    if (!token) {
      notice("Sign in to Ops first.");
      return;
    }
    const repo = yours.find((item) => `${item.owner}/${item.name}` === hubRepo) || yours[0];
    if (!repo) {
      notice("Create a Hub repository first.");
      return;
    }
    setPublishing(true);
    setAccountError("");
    try {
      const data = await opsFetch("/api/apps", {
        token,
        method: "POST",
        body: {
          source: "hub",
          name: repo.name,
          repository: `${repo.owner}/${repo.name}`,
          branch: repo.branch || "main",
          port: hubPack === "dist" ? "80" : "3000",
          buildPack: hubPack,
        },
      });
      notice(data.app?.url ? `Build started. It will be at ${data.app.url}` : "Build started.");
      setOpenSite(data.app?.id || "");
      await loadAccount(token);
    } catch (error) {
      setAccountError(error.message);
    } finally {
      setPublishing(false);
    }
  };

  const addDomain = async (site, host) => {
    setAccountError("");
    try {
      const data = await opsFetch(`/api/apps/${site.id}/domains`, { token, method: "POST", body: { host } });
      notice(data.dns ? `Point ${data.dns.host} A to ${data.dns.address}` : `${host} is on ${site.name}.`);
      await loadAccount(token);
      return data;
    } catch (error) {
      setAccountError(error.message);
      return null;
    }
  };

  const dropDomain = async (site, host) => {
    setAccountError("");
    try {
      await opsFetch(`/api/apps/${site.id}/domains`, { token, method: "DELETE", body: { host } });
      notice(`${host} was removed.`);
      await loadAccount(token);
    } catch (error) {
      setAccountError(error.message);
    }
  };

  const siteList = token ? apps : [];
  const orderList = token ? orders : [];
  const repoList = token ? repos : [];
  const yours = repoList.filter((item) => item.space === "yours");
  const shared = repoList.filter((item) => item.space !== "yours");
  const waiting = (name) => !!token && !loaded[name];

  return (
    <Page wide>
      <div data-tour="ops-links" className="mb-4 flex flex-wrap gap-2">
        {OPS_LINKS.map((link) => (
          <a
            key={link.href}
            href={link.href}
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-9 items-center rounded-lg border border-[var(--stroke)] px-3 text-[12.5px] hover:bg-[var(--hover)]"
          >
            {link.label}
          </a>
        ))}
      </div>

      <div data-tour="ops-cards" className="mb-6 grid gap-3 sm:grid-cols-3">
        <Card className="p-4">
          <div className="text-[11px] text-[var(--faint)]">Hosting</div>
          <div className={`mt-1 text-[18px] ${health?.ok ? "text-[var(--green)]" : "text-[var(--rose)]"}`}>
            {health == null ? "Checking" : health.ok ? "Online" : "Offline"}
          </div>
          <p className="mt-1 text-[12px] text-[var(--muted)]">Live probe of /api/health every 15 seconds.</p>
        </Card>
        <Card className="p-4">
          <div className="text-[11px] text-[var(--faint)]">Wallet</div>
          <div className="mt-1 text-[18px]">{address ? shortenAddress(address) : "Not connected"}</div>
          <p className="mt-1 text-[12px] text-[var(--muted)]">The same address owns the sites, the domains, and the Hub git.</p>
        </Card>
        <Card className="p-4">
          <div className="text-[11px] text-[var(--faint)]">Plan</div>
          <div className="mt-1 text-[18px]">{waiting("billing") ? <Skeleton className="mt-1 h-5 w-24" /> : planLine(token ? billing : null)}</div>
          <p className="mt-1 text-[12px] text-[var(--muted)]">48 hours free, then Plot, Grove, or Canopy. Paid on Ops.</p>
        </Card>
      </div>

      {accountError && <p className="mb-4 text-[13px] text-[var(--rose)]">{accountError}</p>}

      <div data-tour="ops-account">
      <Section title="Account">
        <Card>
          <Row label="Ops session" value={token ? "Signed in on this page" : "Signature, then the authenticator code"}>
            {token ? (
              <Ghost onClick={signOut}>Sign out</Ghost>
            ) : (
              <Primary onClick={signIn}>{signing ? "Waiting…" : isConnected ? "Sign in" : "Log in"}</Primary>
            )}
          </Row>
          {step && (
            <div className="space-y-3 px-4 py-3">
              {step.step === "enroll" && <EnrollSecret secret={step.secret} address={address} />}
              {step.step === "code" && (
                <div className="text-[12.5px] text-[var(--muted)]">Enter the current code from the Ops authenticator.</div>
              )}
              <div className="flex flex-wrap items-end gap-2">
                <div className="w-40">
                  <Field label="Code" value={code} onChange={setCode} placeholder="123456" />
                </div>
                <Primary onClick={submitCode}>{signing ? "Checking…" : "Confirm"}</Primary>
              </div>
            </div>
          )}
        </Card>
      </Section>
      </div>

      <div data-tour="ops-sites">
      <Section title="Your sites">
        {waiting("apps") ? (
          <RowSkeleton rows={2} />
        ) : siteList.length === 0 ? (
          <Card className="px-4 py-3 text-[13px] text-[var(--muted)]">
            {token ? "This address has no sites yet. Publish a Hub repository below." : "Sign in to load the sites for this wallet."}
          </Card>
        ) : (
          <div className="space-y-2">
            {siteList.map((site) => (
              <SiteCard
                key={site.id}
                site={site}
                token={token}
                open={openSite === site.id}
                onOpen={() => setOpenSite((id) => (id === site.id ? "" : site.id))}
                onRedeploy={() => redeploy(site)}
                onAddDomain={(host) => addDomain(site, host)}
                onDropDomain={(host) => dropDomain(site, host)}
              />
            ))}
          </div>
        )}
      </Section>

      </div>

      <Section title="Put a Hub repository on a domain">
        <Card className="space-y-3 p-4">
          <p className="text-[12.5px] leading-5 text-[var(--muted)]">
            Publish a repository from this wallet, then add a domain on the site. Console logs are on each site once it is live.
          </p>
          {yours.length === 0 ? (
            <p className="text-[13px] text-[var(--muted)]">{token ? "Create a repository from Projects + first." : "Sign in to publish from the Hub."}</p>
          ) : (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <div className="mb-1.5 text-[11px] text-[var(--faint)]">Repository</div>
                  <select
                    value={hubRepo || `${yours[0].owner}/${yours[0].name}`}
                    onChange={(event) => setHubRepo(event.target.value)}
                    className="h-10 w-full rounded-lg border border-[var(--stroke)] bg-[var(--input)] px-3 text-[14px] outline-none"
                  >
                    {yours.map((repo) => (
                      <option key={`${repo.owner}/${repo.name}`} value={`${repo.owner}/${repo.name}`}>
                        {repo.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <div className="mb-1.5 text-[11px] text-[var(--faint)]">Build</div>
                  <select
                    value={hubPack}
                    onChange={(event) => setHubPack(event.target.value)}
                    className="h-10 w-full rounded-lg border border-[var(--stroke)] bg-[var(--input)] px-3 text-[14px] outline-none"
                  >
                    {PACKS.map((item) => (
                      <option key={item.id} value={item.id}>{item.label}</option>
                    ))}
                  </select>
                </label>
              </div>
              <Primary onClick={publishHub}>{publishing ? "Working…" : "Publish from Hub"}</Primary>
            </>
          )}
        </Card>
      </Section>

      <div data-tour="ops-publish">
      <Section title="Publish a GitHub repository">
        <Card className="space-y-3 p-4">
          <p className="text-[12.5px] leading-5 text-[var(--muted)]">
            A personal access token is sent once so Ops can install a read-only deploy key. The token is not stored here or on Ops.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Site name" value={name} onChange={setName} placeholder="landing" />
            <Field label="Repository" value={repository} onChange={setRepository} placeholder="owner/name" />
            <Field label="Branch" value={branch} onChange={setBranch} placeholder="main" />
            <label className="block">
              <div className="mb-1.5 text-[11px] text-[var(--faint)]">Build</div>
              <select
                value={pack}
                onChange={(event) => setPack(event.target.value)}
                className="h-10 w-full rounded-lg border border-[var(--stroke)] bg-[var(--input)] px-3 text-[14px] outline-none"
              >
                {PACKS.map((item) => (
                  <option key={item.id} value={item.id}>{item.label}</option>
                ))}
              </select>
            </label>
          </div>
          {githubSent ? (
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[12.5px] text-[var(--muted)]">The GitHub token was sent to Ops and is no longer on this form.</p>
              <Ghost
                onClick={() => {
                  setGithubSent(false);
                  setGithubToken("");
                }}
              >
                Paste another token
              </Ghost>
            </div>
          ) : (
            <Field label="GitHub token" value={githubToken} onChange={setGithubToken} type="password" placeholder="ghp_… or github_pat_…" />
          )}
          <div className="flex flex-wrap gap-2">
            <Ghost onClick={readGithub}>{publishing ? "Working…" : "List repositories"}</Ghost>
            <Primary onClick={publish}>{publishing ? "Working…" : "Publish"}</Primary>
          </div>
          {githubRepos.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {githubRepos.slice(0, 16).map((repo) => (
                <Ghost
                  key={repo.name}
                  active={repository === repo.name}
                  onClick={() => {
                    setRepository(repo.name);
                    setBranch(repo.defaultBranch || "main");
                  }}
                >
                  {repo.name}
                </Ghost>
              ))}
            </div>
          )}
        </Card>
      </Section>

      </div>

      <div data-tour="ops-domains">
      <Section title="Domains">
        <Card className="mb-2 space-y-3 p-4">
          <div className="flex flex-wrap items-end gap-2">
            <div className="min-w-[220px] flex-1">
              <Field tour="ops-domain-input" label="Search" value={query} onChange={setQuery} placeholder="name or name.com" />
            </div>
            <Ghost tour="ops-domain-search" onClick={runSearch}>{searching ? "Searching…" : "Search"}</Ghost>
            <a href={OPS_LINKS[1].href} target="_blank" rel="noreferrer" className="inline-flex h-9 items-center text-[12.5px] underline">
              Register on Ops
            </a>
          </div>
          {search && (
            <div data-tour="ops-domain-results" className="space-y-1">
              {(search.results || []).map((item) => (
                <div key={item.domain} className="flex items-center justify-between gap-3 text-[13px]">
                  <span>{item.domain}</span>
                  <span className={item.available ? "text-[var(--green)]" : "text-[var(--muted)]"}>
                    {item.available ? `${item.usdc} USDC` : "Taken"}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>
        {orderList.length > 0 && (
          <div className="space-y-2">
            {orderList.map((order) => (
              <Card key={order.id} className="flex items-center justify-between gap-3 px-4 py-3">
                <div>
                  <div className="text-[13px]">{order.domain}</div>
                  <div className="text-[11px] text-[var(--muted)]">{order.status} · {order.usdc} USDC</div>
                </div>
                <a href={OPS_LINKS[1].href} target="_blank" rel="noreferrer" className="text-[12.5px] underline">
                  Domains
                </a>
              </Card>
            ))}
          </div>
        )}
      </Section>

      </div>

      <div data-tour="ops-hub">
      <Section title="Ops Hub">
        {waiting("repos") && <RowSkeleton rows={3} />}
        {token && loaded.repos && repoList.length === 0 && <Card className="px-4 py-3 text-[13px] text-[var(--muted)]">No repositories for this address yet.</Card>}
        {!token && <Card className="mb-2 px-4 py-3 text-[13px] text-[var(--muted)]">Sign in to list the git owned by this address.</Card>}
        <RepoList title="Yours" items={yours} />
        <RepoList title="Shared" items={shared} />
      </Section>
      </div>

    </Page>
  );
}

function planLine(billing) {
  if (!billing) return "Sign in to read it";
  if (billing.plan?.name) return billing.plan.name;
  if (billing.free) return "Free window";
  return "No plan";
}

function RowSkeleton({ rows = 2 }) {
  return (
    <div className="space-y-2" aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }, (_, index) => (
        <Card key={index} className="flex items-center justify-between gap-3 px-4 py-3.5">
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-3.5 w-44 max-w-full" />
            <Skeleton className="h-2.5 w-28 max-w-full" />
          </div>
          <Skeleton className="h-3 w-8" />
        </Card>
      ))}
    </div>
  );
}

function RepoList({ title, items }) {
  if (!items.length) return null;
  return (
    <div className="fade-up mb-2 space-y-2">
      <div className="text-[11px] text-[var(--faint)]">{title}</div>
      {items.map((repo) => (
        <Card key={`${repo.owner}/${repo.name}`} className="flex items-center justify-between gap-3 px-4 py-3">
          <div className="min-w-0">
            <a href={hubRepoUrl(repo.owner, repo.name)} target="_blank" rel="noreferrer" className="text-[13px] underline">
              {repo.owner}/{repo.name}
            </a>
            <div className="truncate text-[11px] text-[var(--muted)]">{repo.about || repo.branch || "main"}</div>
          </div>
          <a href={hubCloneUrl(repo.owner, repo.name)} target="_blank" rel="noreferrer" className="shrink-0 text-[12px] text-[var(--faint)]">
            git
          </a>
        </Card>
      ))}
    </div>
  );
}

function SiteCard({ site, token, open, onOpen, onRedeploy, onAddDomain, onDropDomain }) {
  const [pane, setPane] = useState("site");
  const [host, setHost] = useState("");
  const [dns, setDns] = useState(null);
  const domains = Array.isArray(site.domains) ? site.domains : [];
  const repoParts = String(site.repository || "").split("/");
  const repoHref = site.source === "hub" && repoParts.length === 2
    ? hubRepoUrl(repoParts[0], repoParts[1])
    : site.repository
      ? `https://github.com/${site.repository}`
      : "";

  const attach = async () => {
    const result = await onAddDomain(host.trim());
    if (!result) return;
    setHost("");
    setDns(result.dns || null);
  };

  return (
    <Card className="px-4 py-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[14px]">{site.name}</div>
          <div className={`text-[11px] ${site.status === "Live" ? "text-[var(--green)]" : "text-[var(--muted)]"}`}>
            {site.status} · {site.source}
            {site.branch ? ` · ${site.branch}` : ""}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {site.url && (
            <a href={site.url} target="_blank" rel="noreferrer" className="inline-flex h-9 items-center text-[12.5px] underline">
              Open
            </a>
          )}
          {repoHref && (
            <a href={repoHref} target="_blank" rel="noreferrer" className="inline-flex h-9 items-center text-[12.5px] underline">
              Repo
            </a>
          )}
          {token && <Ghost onClick={onRedeploy}>Redeploy</Ghost>}
          {token && <Ghost onClick={onOpen} active={open}>{open ? "Hide" : "Domain & logs"}</Ghost>}
        </div>
      </div>
      {domains.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-3 text-[12px]">
          {domains.map((item) => (
            <a key={item.host} href={item.url} target="_blank" rel="noreferrer" className="underline">
              {item.host}
            </a>
          ))}
        </div>
      )}
      {open && (
        <div className="mt-3 border-t border-[var(--stroke-soft)] pt-3">
          <div className="mb-3 flex flex-wrap gap-1">
            <Ghost active={pane === "site"} onClick={() => setPane("site")}>Domain</Ghost>
            <Ghost active={pane === "logs"} onClick={() => setPane("logs")}>Logs</Ghost>
          </div>
          {pane === "site" ? (
            <div className="space-y-2">
              {domains.map((item) => (
                <div key={item.host} className="flex items-center justify-between gap-3 text-[13px]">
                  <a href={item.url} target="_blank" rel="noreferrer" className="underline">{item.host}</a>
                  <Ghost onClick={() => onDropDomain(item.host)}>Remove</Ghost>
                </div>
              ))}
              <div className="flex flex-wrap items-end gap-2">
                <div className="min-w-[180px] flex-1">
                  <Field label="Custom domain" value={host} onChange={setHost} placeholder="app.example.com" />
                </div>
                <Ghost onClick={attach}>Add domain</Ghost>
              </div>
              <p className="text-[12px] text-[var(--muted)]">
                {dns
                  ? `Create an A record for ${dns.host} pointing to ${dns.address}. Leave any proxy off until HTTPS is issued.`
                  : "A custom domain needs an A record to this host. HTTPS is issued after DNS matches."}
              </p>
            </div>
          ) : (
            <SiteLogs site={site} token={token} />
          )}
        </div>
      )}
    </Card>
  );
}

function SiteLogs({ site, token }) {
  const [kind, setKind] = useState("console");
  const [rows, setRows] = useState(null);
  const [logs, setLogs] = useState("");
  const [openId, setOpenId] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const loadConsole = async () => {
    setBusy(true);
    setError("");
    try {
      const data = await opsFetch(`/api/apps/${site.id}/console`, { token });
      setLogs(data.logs || "The running site has not printed anything yet.");
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  };

  const loadDeploys = async () => {
    setBusy(true);
    setError("");
    try {
      const data = await opsFetch(`/api/apps/${site.id}/deployments`, { token });
      setRows(data.deployments || []);
    } catch (failure) {
      setRows([]);
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (kind === "console") loadConsole();
    else loadDeploys();
  }, [kind, site.id, token]);

  const openDeploy = async (id) => {
    setOpenId(id);
    setLogs("");
    setBusy(true);
    setError("");
    try {
      const data = await opsFetch(`/api/apps/${site.id}/deployments/${id}/logs`, { token });
      setLogs(data.logs || "This deployment has no log yet.");
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1">
        <Ghost active={kind === "console"} onClick={() => setKind("console")}>Console</Ghost>
        <Ghost active={kind === "deployment"} onClick={() => setKind("deployment")}>Deployments</Ghost>
        <Ghost onClick={kind === "console" ? loadConsole : loadDeploys}>{busy ? "Loading…" : "Refresh"}</Ghost>
      </div>
      {error && <p className="text-[12.5px] text-[var(--rose)]">{error}</p>}
      {kind === "deployment" && (
        <div className="space-y-1">
          {(rows || []).map((row) => (
            <button
              key={row.id}
              type="button"
              onClick={() => openDeploy(row.id)}
              className={`flex w-full items-center justify-between rounded-lg px-2 py-2 text-left text-[12.5px] hover:bg-[var(--hover)] ${openId === row.id ? "bg-[var(--sidebar-sel)]" : ""}`}
            >
              <span>{row.status}</span>
              <span className="text-[11px] text-[var(--faint)]">{row.commit || row.createdAt || row.id}</span>
            </button>
          ))}
          {rows?.length === 0 && <p className="text-[12px] text-[var(--faint)]">No deployments yet.</p>}
        </div>
      )}
      <pre className="site-log-view">{logs || (busy ? "Loading…" : kind === "console" ? "Console is empty." : "Pick a deployment.")}</pre>
    </div>
  );
}
