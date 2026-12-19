import { Tools } from "./Tools";
import type { Extension } from "../shared/extensions";
import { useState } from "react";
import { Feather, Map, MessagesSquare, ScanEye, ArrowRight } from "lucide-react";
import { assistantIds, assistants, type AssistantId } from "../shared/assistants";
import { Brand, Horizon, Models, Notice } from "./ui";
import { go, read, save } from "./data";
const icons = { chat: MessagesSquare, writer: Feather, critic: ScanEye, planner: Map };
export type Draft = { text: string; assistant: AssistantId; model: string; tools: Extension[] };
export function Start({
  submit,
  busy = false,
  guest = false,
}: {
  submit: (draft: Draft) => void;
  busy?: boolean;
  guest?: boolean;
}) {
  const [assistant, pick] = useState(() => assistantIds.find((id) => id === read("mode")) || "chat");
  const [model, choose] = useState(() => read("model"));
  const [tools, setTools] = useState<Extension[]>([]);
  const [text, write] = useState(() => read("idea"));
  return (
    <form
      className="start"
      onSubmit={(e) => {
        e.preventDefault();
        submit({ text: text.trim(), assistant, model, tools });
      }}
    >
      <div className="modes">
        {assistantIds.map((id) => {
          const Glyph = icons[id];
          return (
            <button type="button" aria-pressed={id === assistant} key={id} onClick={() => pick(id)}>
              <Glyph />
              {assistants[id].name}
            </button>
          );
        })}
      </div>
      <div className="pad">
        <textarea
          aria-label="Task"
          maxLength={100000}
          placeholder={assistants[assistant].example}
          value={text}
          onChange={(e) => write(e.target.value)}
        />
        {!guest && <Tools selected={tools} change={setTools} disabled={busy} />}
        <footer>
          <Models model={model} choose={choose} />
          <button className="solid" disabled={busy}>
            {busy ? "Opening…" : guest ? "Get started" : text.trim() ? "Send" : "Open chat"} <ArrowRight />
          </button>
        </footer>
      </div>
      {!text && (
        <button type="button" className="hint" onClick={() => write(assistants[assistant].example)}>
          Try this ↗ {assistants[assistant].example}
        </button>
      )}
    </form>
  );
}
export function Welcome() {
  const [error, fail] = useState("");
  return (
    <div className="welcome">
      <header>
        <Brand />
        <a href="#/login">
          Sign in <ArrowRight />
        </a>
      </header>
      <main>
        <section>
          <small>PERSONAL AI WORKSPACE</small>
          <h1>
            Give your ideas
            <br />
            <em>some room.</em>
          </h1>
          <p>Write a first draft, work through a decision or build something with code.</p>
          <Start
            guest
            submit={({ text, assistant, model }) => {
              if (!save("idea", text) || !save("mode", assistant) || !save("model", model)) {
                fail("Your browser cannot keep drafts. Sign in first.");
                return;
              }
              go("/login");
            }}
          />
          <Notice text={error} />
        </section>
        <aside className="poster">
          <Horizon />
          <span>AITAR / STUDIO</span>
          <strong>
            Start with
            <br />a thought.
          </strong>
        </aside>
      </main>
    </div>
  );
}
