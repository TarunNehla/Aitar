import { it, expect, vi, beforeEach, afterEach } from "vitest";
import type { MessageView } from "../../shared/contracts.js";
import { promptHistory, reply, stopDialogue } from "../dialogue.js";
const { store, end, write, source } = vi.hoisted(() => ({
  store: vi.fn(),
  end: vi.fn(),
  write: vi.fn(),
  source: vi.fn(),
}));
vi.mock("../db/store.js", () => ({
  createAgentMessage: store,
  finishRun: end,
  appendEvent: write,
  getActiveBranchMessages: source,
}));
vi.mock("../config.js", () => ({
  config: {
    OPENROUTER_API_KEY: "test-only",
    OPENROUTER_MODEL: "x-ai/grok-4.7",
    OPENROUTER_PROVIDERS: [],
    OPENROUTER_ALLOW_FALLBACKS: true,
    VISION_REQUEST_TIMEOUT_SECONDS: 5,
    LOG_LEVEL: "warn",
  },
}));
const run = {
  id: "run",
  model: "x-ai/grok-4.7",
  sessionId: "session",
  userMessageId: "m",
  maxTurns: 2,
  maxCostUsd: 1,
  thinkingLevel: "medium",
};
function turn(text: string, role = "user") {
  return {
    role,
    status: "complete",
    createdAt: new Date().toISOString(),
    blocks: [{ type: "text", visibility: "both", text }],
  } as MessageView;
}
beforeEach(() => {
  vi.clearAllMocks();
  source.mockResolvedValue([turn("Hello")]);
});
afterEach(() => vi.unstubAllGlobals());
it("keeps complete recent turns and excludes queued, tool and hidden content", () => {
  const hidden = turn("secret");
  hidden.blocks[0].visibility = "internal";
  const rows = [
    turn("old"),
    turn("response", "assistant"),
    turn("new"),
    hidden,
    turn("logs", "tool"),
    { ...turn("pending"), status: "queued" },
  ];
  expect(promptHistory(rows, 36)).toMatchObject([{ role: "user", content: "new" }]);
  expect(() => promptHistory(rows, 3)).toThrow("too large");
});
it("streams a Grok reply through the actual provider adapter and stores it once", async () => {
  const calls: string[] = [];
  vi.stubGlobal("fetch", async (url: string | Request, options?: RequestInit) => {
    if (String(url).includes("/models"))
      return Response.json({
        data: [
          { id: run.model, context_length: 128000, pricing: { prompt: "0.000001", completion: "0.000003" } },
        ],
      });
    calls.push(String(options?.body));
    const events = [
      { delta: { role: "assistant", content: "Good morning!" }, finish_reason: null },
      { delta: {}, finish_reason: "stop" },
    ];
    const sse =
      events
        .map(
          (chunk) =>
            "data: " +
            JSON.stringify({ model: run.model, id: "model-call", choices: [{ index: 0, ...chunk }] }) +
            "\n\n",
        )
        .join("") + "data: [DONE]\n\n";
    return new Response(sse, { headers: { "Content-Type": "text/event-stream" } });
  });
  await reply({...run,thinkingLevel:"xhigh"}, "writer");
  expect(JSON.parse(calls[0]).reasoning.effort).toBe("xhigh");
  expect(calls[0]).toContain(run.model);
  expect(calls[0]).toContain("Hello");
  expect(calls[0]).not.toContain("create_pull_request");
  expect(store).toHaveBeenCalledTimes(1);
  expect(store).toHaveBeenCalledWith(
    expect.objectContaining({ blocks: [{ type: "text", text: "Good morning!" }] }),
  );
  expect(end).toHaveBeenCalledWith(expect.objectContaining({ status: "completed" }));
});
it("stops before inference when cancelled during history loading", async () => {
  vi.stubGlobal("fetch", async () => Response.json({ data: [] }));
  const pending = reply(run, "planner");
  expect(stopDialogue(run.id)).toBe(true);
  await pending;
  expect(end).toHaveBeenCalledWith(expect.objectContaining({ status: "cancelled" }));
  expect(store).not.toHaveBeenCalled();
  expect(stopDialogue(run.id)).toBe(false);
});
