import { useEffect, useState } from "react";
import { useAccount } from "wagmi";
import { readWorkspace, removeWorkspaceMember, saveWorkspaceMember } from "../../opsApi.js";
import { shortenAddress } from "../../web3/config.js";
import { Card, Field, Ghost, Page, Primary, Section } from "../ui.jsx";

function short(address) {
  return shortenAddress(address) || address;
}

export default function WorkspaceView({ token = "", repos = [], onSignIn }) {
  const { address, isConnected } = useAccount();
  const [org, setOrg] = useState(null);
  const [error, setError] = useState("");
  const [invite, setInvite] = useState("");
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
  const owner = org?.role === "owner";

  const toggle = (id) => {
    setPicked((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));
  };

  const inviteWallet = async () => {
    setBusy("invite");
    setError("");
    try {
      const data = await saveWorkspaceMember(token, invite.trim(), picked);
      setOrg(data.organization || org);
      setInvite("");
      setPicked([]);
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
      <Page wide>
        <Card className="px-5 py-6 text-[13.5px] leading-6 text-[var(--muted)]">Connect your wallet to open your workspace.</Card>
      </Page>
    );
  }

  if (!token) {
    return (
      <Page wide>
        <Card className="px-5 py-6">
          <p className="text-[13.5px] leading-6 text-[var(--muted)]">Sign in so this page can read the workspace for this wallet.</p>
          <div className="mt-3">
            <Primary onClick={onSignIn}>Sign in</Primary>
          </div>
        </Card>
      </Page>
    );
  }

  return (
    <Page wide>
      <div className="mb-5">
        <div className="text-[22px]">{org?.name || "Workspace"}</div>
        <p className="mt-1 text-[13px] leading-5 text-[var(--muted)]">
          {owner
            ? "Invite a wallet and choose which of your repositories it can open, edit, and run."
            : `You are a member of ${short(org?.owner || "")}'s workspace. You can open the repositories listed on your row.`}
        </p>
      </div>
      {error && <p className="mb-4 text-[13px] text-[var(--rose)]">{error}</p>}

      <Section title="Members">
        {!org && <Card className="px-4 py-3 text-[13px] text-[var(--muted)]">Reading the workspace…</Card>}
        {org && org.members.length === 0 && (
          <Card className="px-4 py-3 text-[13px] text-[var(--muted)]">No other wallets have access yet.</Card>
        )}
        <div className="grid gap-3">
          {(org?.members || []).map((member) => (
            <Card key={member.address} className="p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="text-[14px]">{short(member.address)}</div>
                  <div className="mt-0.5 font-mono text-[11px] text-[var(--faint)]">{member.address}</div>
                </div>
                {owner && (
                  <Ghost onClick={() => remove(member.address)}>{busy === member.address ? "Removing…" : "Remove"}</Ghost>
                )}
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {member.repos.length === 0 && <span className="text-[12.5px] text-[var(--muted)]">No repositories.</span>}
                {member.repos.map((repo) => (
                  <span key={repo.id} className="rounded-md border border-[var(--stroke)] bg-[var(--panel-soft)] px-2 py-1 text-[12px]">
                    {repo.name}
                  </span>
                ))}
              </div>
            </Card>
          ))}
        </div>
      </Section>

      {owner && (
        <Section title="Invite a wallet">
          <Card className="space-y-3 p-4">
            <Field label="Ethereum address" value={invite} onChange={setInvite} placeholder="0x…" />
            <div>
              <div className="mb-1.5 text-[11px] text-[var(--faint)]">Repositories they can open</div>
              {yours.length === 0 && <p className="text-[13px] text-[var(--muted)]">Create a repository from Projects first.</p>}
              <div className="flex flex-wrap gap-2">
                {yours.map((repo) => {
                  const on = picked.includes(repo.id);
                  return (
                    <button
                      key={repo.id}
                      type="button"
                      onClick={() => toggle(repo.id)}
                      className={`h-8 rounded-lg border px-2.5 text-[12.5px] ${on ? "border-[var(--accent)] text-[var(--accent)]" : "border-[var(--stroke)] text-[var(--muted)]"}`}
                    >
                      {repo.label}
                    </button>
                  );
                })}
              </div>
            </div>
            <Primary onClick={inviteWallet}>{busy === "invite" ? "Saving…" : "Invite"}</Primary>
          </Card>
        </Section>
      )}
    </Page>
  );
}
