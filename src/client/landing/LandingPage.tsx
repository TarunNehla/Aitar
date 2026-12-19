import { useState } from "react";
import { assistantIds, assistants, type AssistantId } from "../../shared/assistants";
import { modelCatalog } from "../../shared/models";
import "./landing.css";

export const draftKey = "aitar.pending";
type Task = { assistant: AssistantId; text: string; model: string };
export function readDraft(): Task | null {
  try {
    const value = JSON.parse(sessionStorage.getItem(draftKey) ?? "null");
    return value && typeof value.text === "string" && assistantIds.includes(value.assistant)
      && (value.model === "" || modelCatalog.some(m => m.id === value.model)) ? value : null;
  } catch { return null; }
}

export function TaskDesk({ onStart, onCode, busy, guest }: {
  onStart: (task: Task) => void; onCode: () => void; busy?: boolean; guest?: boolean;
}) {
  const [task, setTask] = useState<Task>(() => readDraft() ?? { assistant: "chat", text: "", model: "" });
  const example = assistants[task.assistant].example;
  return <div className="desk-wrap">
    <form className="desk" onSubmit={event => { event.preventDefault(); onStart(task); }}>
      <h1>What’s on your mind?</h1>
      <div className="modes">
        {assistantIds.map(id => <button key={id} type="button" aria-pressed={task.assistant === id}
          onClick={() => setTask({ ...task, assistant: id })}>{assistants[id].name}</button>)}
      </div>
      <div className="paper">
        <textarea aria-label="Your task" placeholder={example} value={task.text}
          onChange={event => setTask({ ...task, text: event.target.value })} />
        <div className="desk-row">
          <select aria-label="Model" value={task.model} onChange={event => setTask({ ...task, model: event.target.value })}>
            <option value="">Workspace default</option>
            {modelCatalog.map(m => <option key={m.id} value={m.id}>{m.label}</option>)}
          </select>
          <button className="primary-button" disabled={busy}>{guest ? "Get started" : busy ? "Opening…" : "Open chat"} →</button>
        </div>
      </div>
      {!task.text && <button type="button" className="sample" onClick={() => setTask({ ...task, text: example })}>Try “{example}”</button>}
      <button className="ghost-button" type="button" onClick={onCode}>Work with a repository →</button>
    </form>
  </div>;
}

export function LandingPage({ onGetStarted }: { onGetStarted: () => void }) {
  const [error, setError] = useState(false);
  return <main className="front">
    <header className="desk-row"><strong><img src="/logo.png" alt="" /> Aitar</strong>
      <button className="ghost-button" onClick={onGetStarted}>Sign in</button></header>
    <TaskDesk guest onStart={task => {
      try {
        sessionStorage.setItem(draftKey, JSON.stringify(task));
        sessionStorage.removeItem("aitar.code");
        onGetStarted();
      } catch { setError(true); }
    }} onCode={() => {
      try {
        sessionStorage.setItem("aitar.code", "1");
        sessionStorage.removeItem(draftKey);
        onGetStarted();
      } catch { setError(true); }
    }} />
    <footer>{error ? "Enable tab storage to keep a draft, or sign in above." : "Sign in to review your draft before sending."}</footer>
  </main>;
}
