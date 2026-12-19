import { useState, useEffect, useRef } from "react";
import { ArrowLeft, ChevronUp, ChevronDown, Maximize2, Minimize2, X } from "lucide-react";
import { Notice } from "./ui";
import { problem } from "./data";

type Frame = { open: boolean; data?: string; url?: string; mine?: boolean; held?: boolean };
export function Browser({
  path,
  token,
  hide,
  insert,
  coding,
}: {
  path: string;
  token: string;
  hide: () => void;
  insert: (text: string) => void;
  coding: boolean;
}) {
  const [frame, render] = useState<Frame>();
  const [busy, lock] = useState(false);
  const [error, fail] = useState("");
  const [expanded, expand] = useState(false);
  const [version, refresh] = useState(0);
  const url = "/api/" + path + "/browser";
  const operator = { "x-aitar-operator": token };
  const sending = useRef(false);
  useEffect(() => {
    const abort = new AbortController();
    let timer = 0;
    async function watch() {
      if (abort.signal.aborted || document.hidden) return;
      let again = true;
      try {
        const response = await fetch(url, { signal: abort.signal, headers: operator, cache: "no-store" });
        if (!response.ok || !response.body) throw Error("Preview unavailable");
        const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
        let pending = "";
        while (!abort.signal.aborted) {
          const { value, done } = await reader.read();
          if (done) break;
          pending += value;
          const lines = pending.split("\n");
          pending = lines.pop() || "";
          for (const line of lines) {
            if (!line) continue;
            const next = JSON.parse(line) as Frame;
            if (!next.open) again = false;
            if (!abort.signal.aborted) {
              render(next);
              fail((current) => (current.startsWith("Preview disconnected") ? "" : current));
            }
          }
        }
      } catch {
        if (!abort.signal.aborted) fail("Preview disconnected. Reconnecting…");
      }
      if (again && !abort.signal.aborted) timer = window.setTimeout(watch, 900);
    }
    const visibility = () => refresh((v) => v + 1);
    document.addEventListener("visibilitychange", visibility);
    void watch();
    return () => {
      abort.abort();
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [version, url, token]);
  async function send(kind: string, params: Record<string, unknown> = {}) {
    if (sending.current) return;
    sending.current = true;
    lock(true);
    fail("");
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { ...operator, "content-type": "application/json" },
        body: JSON.stringify({ kind, ...params }),
      });
      const value = await response.json();
      if (!response.ok) throw Error(value.error || "Action failed");
      if (kind === "excerpt") {
        if (!value.excerpt) throw Error("No readable text on this page.");
        insert(value.excerpt);
      }
      if (kind === "close") {
        hide();
        return;
      }
      if (kind === "take" || kind === "release" || kind === "navigate") refresh((v) => v + 1);
    } catch (e) {
      fail(problem(e));
    } finally {
      lock(false);
      sending.current = false;
    }
  }
  return (
    <section className={"browser-pane" + (expanded ? " wide" : "")}>
      <div className="bar">
        <strong>
          {busy
            ? "Working…"
            : frame?.mine
              ? "You have control"
              : frame?.held
                ? "Paused"
                : frame?.open
                  ? "Live browser"
                  : "Browser"}
        </strong>
        {frame?.mine ? (
          <>
            {coding && (
              <button disabled={busy} onClick={() => send("release")}>
                Return to agent
              </button>
            )}
            <button disabled={busy} onClick={() => send("close")}>
              End session
            </button>
          </>
        ) : (
          <button className="solid" disabled={busy || !frame} onClick={() => send("take")}>
            {frame?.open ? "Take control" : "Start browser"}
          </button>
        )}
        <button aria-label="Resize browser" onClick={() => expand(!expanded)}>
          {expanded ? <Minimize2 /> : <Maximize2 />}
        </button>
        <button aria-label="Hide browser" onClick={hide}>
          <X />
        </button>
      </div>
      <Notice text={error} />
      {frame?.open && (
        <>
          <div className="address">{frame.url}</div>
          {frame.mine && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void send("navigate", { url: new FormData(e.currentTarget).get("url") });
              }}
            >
              <button type="button" disabled={busy} aria-label="Back" onClick={() => send("back")}>
                <ArrowLeft />
              </button>
              <input
                placeholder="https://example.org"
                required
                name="url"
                aria-label="Address"
                autoComplete="off"
              />
              <button disabled={busy}>Go</button>
            </form>
          )}
          <button
            className="screen"
            disabled={!frame.mine || busy}
            aria-label="Click browser page"
            onClick={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              void send("click", { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height });
            }}
          >
            <img draggable={false} alt="Remote browser" src={"data:image/jpeg;base64," + frame.data} />
          </button>
          {frame.mine && (
            <>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const form = e.currentTarget;
                  void send("text", { text: new FormData(form).get("text") });
                  form.reset();
                }}
              >
                <input
                  name="text"
                  required
                  placeholder="Type into focused field"
                  autoComplete="off"
                  type="password"
                  aria-label="Browser text"
                  maxLength={2000}
                />
                <button disabled={busy}>Type</button>
              </form>
              <div className="bar">
                {["Tab", "Enter", "Backspace", "Escape"].map((key) => (
                  <button disabled={busy} key={key} onClick={() => send("key", { key })}>
                    {key}
                  </button>
                ))}
                <button
                  disabled={busy}
                  aria-label="Scroll up"
                  onClick={() => send("wheel", { amount: -550 })}
                >
                  <ChevronUp />
                </button>
                <button
                  disabled={busy}
                  aria-label="Scroll down"
                  onClick={() => send("wheel", { amount: 550 })}
                >
                  <ChevronDown />
                </button>
                <button disabled={busy} onClick={() => send("excerpt")}>
                  Add excerpt to draft
                </button>
              </div>
              <p>
                Use public or test data. The agent can see this page after handoff. End the session to discard
                browser state.
              </p>
            </>
          )}
        </>
      )}
      {!frame?.open && (
        <p>{frame ? "Start an isolated Chromium session to open a page here." : "Connecting…"}</p>
      )}
    </section>
  );
}
