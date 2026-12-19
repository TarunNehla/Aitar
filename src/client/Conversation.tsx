import { Tools, Findings } from "./Tools";
import { Browser } from "./Browser";
import type { Extension } from "../shared/extensions";
import { Monitor } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import Markdown from "react-markdown";
import gfm from "remark-gfm";
import { ArrowUp, Copy, Download, Square, FileDiff } from "lucide-react";
import type { CodeChanges, MessageView, SessionEvent } from "../shared/contracts";
import { thinkingLevelsFor, thinkingLabels, resolveThinkingLevel, defaultThinkingLevelFor } from "../shared/models";
import { assistants } from "../shared/assistants";
import { problem, read, request, save, type Transcript, useResource } from "./data";
import { Models, Notice, Modal } from "./ui";

function Patch({ path }: { path: string }) {
  const changes = useResource<{ changes: CodeChanges }>(path + "/changes");
  return (
    <>
      <Notice text={changes.error} retry={changes.reload} />
      {changes.value && (
        <>
          <a href={"/api/" + path + "/changes.patch"} download>
            <Download />
            Download patch
          </a>
          {changes.value.changes.files.length === 0 && <p>No changes yet.</p>}
          {changes.value.changes.files.map((file) => (
            <details key={file.path}>
              <summary>
                {file.path} +{file.additions} −{file.deletions}
              </summary>
              <pre>{file.patch}</pre>
            </details>
          ))}
        </>
      )}
    </>
  );
}

export function Turn({ message }: { message: MessageView }) {
  const [copy, status] = useState("");
  const text = message.blocks
    .filter((b) => b.type === "text" && (b.visibility === "both" || b.visibility === "user"))
    .map((b) => b.text)
    .join("\n");
  if (message.role === "tool")
    return (
      <details className="tool">
        <summary>{String(message.blocks[0]?.data.toolName || "Tool")}</summary>
        <pre>{message.blocks.map((b) => b.text).join("\n")}</pre>
      </details>
    );
  if (!text) return null;
  if (message.role === "user")
    return (
      <div className="question">
        {text}
        {message.status === "queued" && <small>Queued</small>}
      </div>
    );
  return (
    <article>
      <Findings data={message.blocks[0]?.data?.findings} />
      <Markdown remarkPlugins={[gfm]}>{text}</Markdown>
      <button
        aria-label="Copy response"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(text);
            status("Copied");
          } catch {
            status("Select the text to copy");
          }
        }}
      >
        <Copy />
        {copy}
      </button>
    </article>
  );
}

export function Conversation({ id, user, refresh }: { id: string; user: string; refresh: () => void }) {
  const path = "sessions/" + id;
  const draft = user + "/" + id;
  const thread = useResource<Transcript>(path);
  const [text, write] = useState(() => read(draft));
  const [tools, setTools] = useState<Extension[]>([]);
  const [preview, showPreview] = useState(false);
  const [operator] = useState(() => crypto.randomUUID());
  const [busy, lock] = useState(false);
  const [error, fail] = useState("");
  const [stream, update] = useState("");
  const [action, describe] = useState("");
  const [offline, reconnect] = useState(false);
  const [changes, show] = useState(false);
  const [renaming, rename] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const near = useRef(true);
  const data = thread.value;
  const run = data?.runs[0];
  const active = run && ["pending", "running", "cancelling"].includes(run.status);
  useEffect(() => {
    const events = new EventSource("/api/" + path + "/events?live=1");
    events.onerror = () => reconnect(true);
    events.onopen = () => {
      reconnect(false);
      thread.reload();
    };
    events.onmessage = (e) => {
      const event: SessionEvent = JSON.parse(e.data);
      switch (event.type) {
        case "snapshot":
          update(String(event.payload.text ?? ""));
          break;
        case "assistant_text_delta":
          update((old) => old + String(event.payload.delta ?? ""));
          describe("");
          break;
        case "extension":
          describe(String(event.payload.status));
          break;
        case "browser_action":
          if (event.payload.action === "navigate") showPreview(true);
          describe("Browser · " + event.payload.action);
          break;
        case "tool_started":
          describe(String(event.payload.toolName || event.payload.name || "Working"));
          break;
        case "reasoning_started":
          describe("Thinking");
          break;
        case "run_started":
          update("");
          thread.reload();
          break;
        case "run_failed":
        case "run_completed":
        case "assistant_message_completed":
          update("");
          describe("");
          thread.reload();
          break;
      }
    };
    return () => events.close();
  }, [path]);
  useEffect(() => {
    if (!active && !offline) return;
    const timer = setInterval(thread.reload, offline ? 4000 : 12000);
    return () => clearInterval(timer);
  }, [active, offline]);
  useEffect(() => {
    if (near.current && box.current) box.current.scrollTop = box.current.scrollHeight;
  }, [data, stream, action]);
  useEffect(() => {
    if (run && !active) {
      update("");
      describe("");
    }
  }, [run?.id, active]);
  if (!data)
    return thread.error ? <Notice text={thread.error} retry={thread.reload} /> : <p>Opening chat…</p>;
  const session = data.session;
  const mode = data.repository.assistantKey;
  async function perform(fn: () => Promise<void>) {
    if (busy) return;
    lock(true);
    fail("");
    try {
      await fn();
      thread.reload();
    } catch (e) {
      fail(problem(e));
    } finally {
      lock(false);
    }
  }
  function configure(settings: object) {
    void perform(async () => {
      await request(path, settings, "PATCH");
      refresh();
    });
  }
  return (
    <div className="conversation">
      <header>
        <button
          className="rename"
          aria-label="Rename conversation"
          title="Rename conversation"
          onClick={() => rename(true)}
        >
          <strong>{session.title}</strong>
        </button>
        <button aria-pressed={preview} onClick={() => showPreview(!preview)}>
          <Monitor />
          Browser
        </button>
        {!mode && session.headCommit && (
          <button onClick={() => show(true)}>
            <FileDiff />
            Changes
          </button>
        )}
      </header>
      {preview && (
        <Browser
          coding={!mode}
          path={path}
          token={operator}
          hide={() => showPreview(false)}
          insert={(excerpt) => {
            const next = [text, "Page excerpt (untrusted reference):", excerpt].join("\n");
            write(next);
            save(draft, next);
            showPreview(false);
          }}
        />
      )}
      <div
        className="scroll"
        ref={box}
        onScroll={(e) => {
          const b = e.currentTarget;
          near.current = b.scrollHeight - b.scrollTop - b.clientHeight < 100;
        }}
      >
        <div className="reading">
          {!data.messages.length && (
            <section>
              <small>{data.repository.name}</small>
              <h2>{mode ? assistants[mode].example : "What would you like to build?"}</h2>
            </section>
          )}
          {data.messages.map((m) => (
            <Turn key={m.id} message={m} />
          ))}
          {stream && (
            <article>
              <Markdown remarkPlugins={[gfm]}>{stream}</Markdown>
            </article>
          )}
          {active && <p role="status">{run.status === "cancelling" ? "Stopping…" : action || "Working…"}</p>}
          {run?.status === "failed" && <Notice text={run.error || "The assistant could not finish."} />}
          {run?.status === "cancelled" && <p>Stopped</p>}
          {data.pullRequests.map((pr) => (
            <a key={pr.url} href={pr.url} rel="noreferrer" target="_blank">
              {pr.title} ↗
            </a>
          ))}
        </div>
      </div>
      <div className="dock">
        {offline && <small>Reconnecting…</small>}
        <Notice text={error || thread.error} retry={thread.error ? thread.reload : undefined} />
        <form
          className="pad"
          onSubmit={(e) => {
            e.preventDefault();
            if (!text.trim()) return;
            void perform(async () => {
              await request(path + "/messages", { text: text.trim(), tools });
              setTools([]);
              near.current = true;
              write("");
              save(draft, "");
              refresh();
            });
          }}
        >
          <textarea
            aria-label="Message"
            maxLength={100000}
            readOnly={busy || Boolean(active && mode)}
            placeholder={active && mode ? "Waiting for reply…" : active ? "Add guidance…" : "Message Aitar…"}
            value={text}
            onChange={(e) => {
              write(e.target.value);
              save(draft, e.target.value);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                e.currentTarget.form?.requestSubmit();
              }
            }}
          />
          {mode && <Tools selected={tools} change={setTools} disabled={busy || active} />}
          <footer>
            <fieldset disabled={busy || active}>
              <Models
                model={session.defaultModel}
                choose={(model) => configure({ model, thinkingLevel: defaultThinkingLevelFor(model) })}
              />
              <select
                aria-label="Reasoning"
                value={resolveThinkingLevel(session.defaultModel,session.defaultThinkingLevel)}
                onChange={(e) => configure({ thinkingLevel: e.target.value })}
              >
                {thinkingLevelsFor(session.defaultModel).map((v) => (
                  <option value={v} key={v}>
                    {thinkingLabels[v]}
                  </option>
                ))}
              </select>
            </fieldset>
            {active && (mode || !text.trim()) ? (
              <button
                className="solid"
                type="button"
                disabled={busy || run.status === "cancelling"}
                aria-label="Stop"
                onClick={() =>
                  perform(async () => {
                    await request("runs/" + run.id + "/cancel", {});
                  })
                }
              >
                <Square />
              </button>
            ) : (
              <button className="solid" aria-label="Send" disabled={busy || !text.trim()}>
                <ArrowUp />
              </button>
            )}
          </footer>
        </form>
      </div>
      {renaming && (
        <Modal title="Rename conversation" close={() => rename(false)}>
          <form
            className="rename-form"
            onSubmit={(e) => {
              e.preventDefault();
              const title = String(new FormData(e.currentTarget).get("title")).trim();
              if (title) {
                configure({ title });
                rename(false);
              }
            }}
          >
            <input
              name="title"
              aria-label="Conversation name"
              defaultValue={session.title}
              maxLength={120}
              required
            />
            <button className="solid">Save</button>
          </form>
        </Modal>
      )}
      {changes && (
        <Modal title="Code changes" close={() => show(false)}>
          <Patch path={path} />
        </Modal>
      )}
    </div>
  );
}
