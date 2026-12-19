import { afterEach, expect, it, vi } from "vitest";
import { gather } from "../extensions.js";
const input = {
  userId: "owner",
  question: "What is space?",
  model: "x-ai/grok-4.7",
  rates: { input: 1, output: 2, cacheRead: 0, cacheWrite: 0 },
  maxCost: 1,
  signal: new AbortController().signal,
  progress: vi.fn(),
};
afterEach(() => vi.unstubAllGlobals());
function result(links: string[] = []) {
  return Response.json({
    choices: [
      { message: { content: "Test answer", annotations: links.map((url) => ({ url_citation: { url } })) } },
    ],
    usage: { prompt_tokens: 7, completion_tokens: 3, cost: 0.01 },
  });
}
it("runs exactly two independent leaf agents in parallel and charges both", async () => {
  const calls = vi.fn(async (_url: string, init: RequestInit) => {
    expect(JSON.parse(String(init.body)).tools).toBeUndefined();
    await Promise.resolve();
    return result();
  });
  vi.stubGlobal("fetch", calls);
  const task = gather({ ...input, tools: ["team", "team"] });
  expect(calls).toHaveBeenCalledTimes(2);
  const { usage, findings } = await task;
  expect(usage).toEqual({ inputTokens: 14, outputTokens: 6, costUsd: 0.02 });
  expect(findings.map((f) => f.label)).toEqual(["Planner", "Reviewer"]);
});
it("sends only the question for web search and filters unsafe citations", async () => {
  const calls = vi.fn(async (_url: string, _init: RequestInit) =>
    result(["javascript:void(0)", "https://example.org/"]),
  );
  vi.stubGlobal("fetch", calls);
  const { findings } = await gather({ ...input, tools: ["web"] });
  const payload = JSON.parse(String(calls.mock.calls[0][1].body));
  expect(payload.tools[0]).toMatchObject({
    type: "openrouter:web_search",
    parameters: { max_total_results: 4 },
  });
  expect(payload.messages[1].content).toBe(input.question);
  expect(findings[0].links).toEqual([{ url: "https://example.org/", title: "https://example.org/" }]);
});
it("reports unverified web results and prevents over-budget delegation", async () => {
  const calls = vi.fn(async () => result());
  vi.stubGlobal("fetch", calls);
  expect((await gather({ ...input, tools: ["web"] })).findings[0].summary).toContain("Unavailable");
  expect((await gather({ ...input, maxCost: 0, tools: ["team"] })).findings[0].summary).toContain("budget");
  expect(calls).toHaveBeenCalledTimes(1);
});
it("does no external work by default", async () => {
  const calls = vi.fn();
  vi.stubGlobal("fetch", calls);
  expect((await gather({ ...input, tools: [] })).findings).toEqual([]);
  expect(calls).not.toHaveBeenCalled();
});
