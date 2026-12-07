import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const store = vi.hoisted(() => ({
  updateSessionEnvironment: vi.fn(),
  finishRun: vi.fn(async () => {}),
}));
const emitted = vi.hoisted(() => [] as Array<{ runId: string; type: string; payload: unknown }>);

vi.mock("../../../db/store.js", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  updateSessionEnvironment: store.updateSessionEnvironment,
  finishRun: store.finishRun,
}));

vi.mock("../../../events/event-writer.js", () => ({
  EventWriter: class {
    constructor(
      readonly sessionId: string,
      readonly runId: string,
    ) {}
    async emit(type: string, payload: unknown = {}) {
      emitted.push({ runId: this.runId, type, payload });
    }
    live() {}
    delta() {}
    async drain() {}
  },
}));

vi.mock("../../../config.js", async (importOriginal) => {
  const actual = await importOriginal<{ config: Record<string, unknown> }>();
  return { ...actual, config: { ...actual.config, OPENROUTER_API_KEY: "test-key" } };
});

const { executeRun, activeRuns, CANCEL_GRACE_MS } = await import("../agent-runner.js");

const run = {
  id: "run-stuck",
  sessionId: "session-stuck",
  userMessageId: "message-1",
  model: "z-ai/glm-5.3-flash",
  thinkingLevel: "high",
  maxCostUsd: 2,
  maxTurns: 30,
};
const relation = {
  session: { id: "session-stuck", baseBranch: "main", baseCommit: "abc", headCommit: "abc" },
  repository: { id: "repo-1", repositoryUrl: "https://github.com/octocat/Hello-World" },
} as never;

beforeEach(() => {
  vi.useFakeTimers();
  emitted.length = 0;
  store.finishRun.mockClear();
  // The first environment update never settles, like a query on a dead connection.
  store.updateSessionEnvironment.mockReset();
  store.updateSessionEnvironment.mockImplementationOnce(() => new Promise(() => {}));
  store.updateSessionEnvironment.mockResolvedValue(undefined);
});

afterEach(() => {
  vi.useRealTimers();
});

describe("cancelling a run that stopped responding", () => {
  it("force-stops it after the grace period and tells the client it was cancelled", async () => {
    const finished = executeRun(run as never, relation);
    await vi.advanceTimersByTimeAsync(0);

    expect(activeRuns.cancel(run.id)).toBe(true);
    await vi.advanceTimersByTimeAsync(CANCEL_GRACE_MS - 1);
    expect(store.finishRun).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1);
    await finished;

    expect(store.finishRun).toHaveBeenCalledWith(
      expect.objectContaining({ runId: run.id, status: "cancelled" }),
    );
    expect(emitted).toContainEqual({ runId: run.id, type: "run_completed", payload: { status: "cancelled" } });
    expect(activeRuns.cancel(run.id)).toBe(false);
  });

  it("does nothing for a run it does not know", () => {
    expect(activeRuns.cancel("unknown-run")).toBe(false);
  });
});
