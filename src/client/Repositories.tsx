import { useState } from "react";
import { GitFork, Plus } from "lucide-react";
import { request, type Space, useResource } from "./data";
import { Notice } from "./ui";
export function Repositories({
  spaces,
  open,
  busy,
}: {
  spaces: Space[];
  open: (fn: () => Promise<string>) => void;
  busy: boolean;
}) {
  const accounts = useResource<{ installations: { installationId: number; accountLogin: string }[] }>(
    "github/installations",
  );
  const [account, pick] = useState("");
  const repos = useResource<{ repositories: { githubRepositoryId: number; fullName: string }[] }>(
    account ? "github/installations/" + account + "/repositories" : "",
  );
  const [url, edit] = useState("");
  function connect(data: object) {
    open(async () => {
      const { repository } = await request<{ repository: Space }>("repositories", data);
      return repository.id;
    });
  }
  return (
    <section className="repositories">
      <small>DEVELOPER TOOLS</small>
      <h1>Start a coding session</h1>
      {spaces
        .filter((s) => !s.assistantKey)
        .map((s) => (
          <button key={s.id} disabled={busy} onClick={() => open(async () => s.id)}>
            <GitFork />
            {s.name}
            <Plus />
          </button>
        ))}
      <h2>Connect GitHub</h2>
      <Notice text={accounts.error} retry={accounts.reload} />
      <button
        className="solid"
        disabled={busy}
        onClick={() =>
          open(async () => {
            const { url } = await request<{ url: string }>("github/installations/start", {});
            location.assign(url);
            return "";
          })
        }
      >
        Manage access on GitHub ↗
      </button>
      {Boolean(accounts.value?.installations.length) && (
        <select aria-label="GitHub account" value={account} onChange={(e) => pick(e.target.value)}>
          <option value="">Select an account</option>
          {accounts.value!.installations.map((a) => (
            <option key={a.installationId} value={a.installationId}>
              {a.accountLogin}
            </option>
          ))}
        </select>
      )}
      <Notice text={repos.error} retry={repos.reload} />
      {account && !repos.value && !repos.error && <p>Loading repositories…</p>}
      {repos.value?.repositories.length === 0 && <p>No repositories available.</p>}
      {repos.value?.repositories.map((r) => (
        <button
          key={r.githubRepositoryId}
          disabled={busy}
          onClick={() =>
            connect({ installationId: Number(account), githubRepositoryId: r.githubRepositoryId })
          }
        >
          {r.fullName}
          <Plus />
        </button>
      ))}
      <h2>Public repository</h2>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          connect({
            repositoryUrl: url,
            name:
              new URL(url).pathname
                .split("/")
                .filter(Boolean)
                .pop()
                ?.replace(/\.git$/, "") || "Project",
          });
        }}
      >
        <input
          aria-label="Repository URL"
          type="url"
          required
          value={url}
          placeholder="https://github.com/owner/project"
          onChange={(e) => edit(e.target.value)}
        />
        <button className="solid" disabled={busy}>
          Connect
        </button>
      </form>
    </section>
  );
}
