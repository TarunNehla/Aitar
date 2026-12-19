import { useEffect, useState } from "react";
import { Menu, Plus, FolderGit2, Search, UserRound, X } from "lucide-react";
import { identity, go, problem, request, save, useResource, type Space, type Chat } from "../data";
import { Welcome, Start, type Draft } from "../Welcome";
import { Access } from "../Access";
import { Brand, Modal, Notice } from "../ui";
import { Account } from "../Account";
import { Repositories } from "../Repositories";
import { Conversation } from "../Conversation";

export function App() {
  const session = identity.useSession();
  const [route, set] = useState(() => location.hash.slice(1));
  useEffect(() => {
    const update = () => set(location.hash.slice(1));
    window.addEventListener("hashchange", update);
    return () => window.removeEventListener("hashchange", update);
  }, []);
  if (location.pathname === "/reset-password") return <Access />;
  if (session.isPending)
    return (
      <main className="loading">
        <Brand />
        Opening workspace…
      </main>
    );
  if (session.error) return <Notice text="Unable to reach Aitar." retry={() => location.reload()} />;
  if (!session.data)
    return route === "/login" ||
      ["/login", "/auth"].includes(location.pathname) ||
      location.search.includes("error=") ? (
      <Access />
    ) : (
      <Welcome />
    );
  return <Studio key={session.data.user.id} user={session.data.user} route={route} />;
}
function Studio({ user, route }: { user: { id: string; name: string; email: string }; route: string }) {
  const history = useResource<{ sessions: Chat[] }>("sessions");
  const spaces = useResource<{ repositories: Space[] }>("repositories");
  const [menu, toggle] = useState(false);
  const [account, settings] = useState(false);
  const [filter, search] = useState("");
  const [busy, lock] = useState(false);
  const [error, fail] = useState("");
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.has("github_installation") || params.has("github_error")) {
      window.history.replaceState(null, "", "/#/code");
      if (params.has("github_error"))
        fail("GitHub could not connect. Check repository access and try again.");
      window.dispatchEvent(new Event("hashchange"));
    }
  }, []);
  useEffect(() => {
    toggle(false);
  }, [route]);
  const chat = /^\/c\/([a-zA-Z0-9-]+)$/.exec(route)?.[1];
  function navigate(to: string) {
    toggle(false);
    fail("");
    go(to);
  }
  async function create(input: Draft | (() => Promise<string>)) {
    if (busy) return;
    lock(true);
    fail("");
    try {
      const coding = typeof input === "function";
      const repo = coding ? await input() : null;
      if (coding && !repo) return;
      const text = coding ? "" : input.text;
      const { session } = await request<{ session: { id: string } }>(
        coding ? "repositories/" + repo + "/chats" : "assistant-chats",
        coding
          ? {}
          : {
              assistant: input.assistant,
              model: input.model || undefined,
              title: Array.from(text.replace(/\s+/g, " ")).slice(0, 70).join("") || undefined,
            },
      );
      if (!coding) {
        save("idea", "");
        save("mode", "");
        save("model", "");
        if (text) {
          save(user.id + "/" + session.id, text);
          try {
            await request("sessions/" + session.id + "/messages", { text,tools:input.tools });
            save(user.id + "/" + session.id, "");
          } catch (e) {
            fail(problem(e));
          }
        }
      }
      history.reload();
      spaces.reload();
      go("/c/" + session.id);
    } catch (e) {
      fail(problem(e));
    } finally {
      lock(false);
    }
  }
  return (
    <div className={"studio" + (menu ? " expanded" : "")}>
      <nav>
        <header>
          <Brand />
          <button className="mobile" aria-label="Close menu" onClick={() => toggle(false)}>
            <X />
          </button>
        </header>
        <button className="solid" onClick={() => navigate("/")}>
          <Plus />
          New chat
        </button>
        <button onClick={() => navigate("/code")}>
          <FolderGit2 />
          Code
        </button>
        <label className="search">
          <Search />
          <input
            type="search"
            placeholder="Find a chat"
            aria-label="Find a chat"
            value={filter}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <small>HISTORY</small>
        <div className="history">
          <Notice text={history.error} retry={history.reload} />
          {history.value?.sessions.length === 0 && <p>Your conversations will appear here.</p>}
          {history.value?.sessions
            .filter((c) =>
              (c.session.title + " " + c.repository.name).toLowerCase().includes(filter.toLowerCase()),
            )
            .map((c) => (
              <button
                key={c.session.id}
                aria-current={chat === c.session.id ? "page" : undefined}
                onClick={() => navigate("/c/" + c.session.id)}
              >
                <strong>{c.session.title}</strong>
                <span>{c.repository.name}</span>
              </button>
            ))}
        </div>
        <button onClick={() => settings(true)}>
          <UserRound />
          {user.name || "Account"}
        </button>
      </nav>
      <main>
        <header className="mobile">
          <button aria-label="Open menu" onClick={() => toggle(true)}>
            <Menu />
          </button>
          <Brand />
        </header>
        <Notice text={error} />
        {chat ? (
          <Conversation key={chat} user={user.id} id={chat} refresh={history.reload} />
        ) : (
          <div className="canvas">
            {route === "/code" ? (
              <>
                <Notice text={spaces.error} retry={spaces.reload} />
                <Repositories spaces={spaces.value?.repositories || []} busy={busy} open={create} />
              </>
            ) : (
              <section>
                <small>YOUR WORKSPACE</small>
                <h1>Where should we start?</h1>
                <Start submit={create} busy={busy} />
              </section>
            )}
          </div>
        )}
      </main>
      {account && (
        <Modal title="Account" close={() => settings(false)}>
          <Account email={user.email} />
        </Modal>
      )}
    </div>
  );
}
