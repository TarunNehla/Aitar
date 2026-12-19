import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { App } from "./App";
import { Conversation } from "../Conversation";
import { Start } from "../Welcome";
import { assistantIds } from "../../shared/assistants";
const { session, social } = vi.hoisted(() => ({ session: vi.fn(), social: vi.fn() }));
vi.mock("better-auth/react", () => ({
  createAuthClient: () => ({ useSession: session, signIn: { social } }),
}));
const user = { id: "test", name: "Ari", email: "test@example.com" };
const repository = { id: "drafts", name: "Writer", assistantKey: "writer" };
const chats = ["First draft", "Second draft"].map((title, index) => ({
  session: { id: "item" + index, title, defaultModel: "x-ai/grok-4.7", defaultThinkingLevel: "medium" },
  repository,
}));
const reply = (value: unknown) => new Response(JSON.stringify(value));
const send = vi.fn(async (path: string, init?: RequestInit) => {
  if (path === "/api/auth-methods") return reply({ emailPassword: true });
  if (path === "/api/sessions") return reply({ sessions: chats });
  if (path === "/api/repositories") return reply({ repositories: [] });
  if (path === "/api/assistant-chats") return reply(chats[0]);
  if (path.endsWith("/messages")) return reply({});
  return reply({ ...chats[path.endsWith("item1") ? 1 : 0], messages: [], runs: [], pullRequests: [] });
});
class Feed {
  static latest: Feed;
  close = vi.fn();
  onmessage?: (event: { data: string }) => void;
  constructor() {
    Feed.latest = this;
  }
}
beforeEach(() => {
  vi.clearAllMocks();
  window.history.replaceState(null, "", "/");
  sessionStorage.clear();
  session.mockReturnValue({ data: null });
  vi.stubGlobal("fetch", send);
  vi.stubGlobal("EventSource", Feed);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
it("keeps a guest draft through login and waits for an explicit send", async () => {
  const page = render(<App />);
  fireEvent.click(screen.getByText("Writer"));
  fireEvent.change(screen.getByLabelText("Task"), { target: { value: "Invitation" } });
  fireEvent.change(screen.getByLabelText("Model"), { target: { value: "x-ai/grok-4.7" } });
  fireEvent.click(screen.getByText("Get started"));
  expect(await screen.findByText(/Your draft is here/)).toBeDefined();
  session.mockReturnValue({ data: { user } });
  page.rerender(<App />);
  expect(screen.getByDisplayValue("Invitation")).toBeDefined();
  expect(send.mock.calls.some(([path]) => path.endsWith("/messages"))).toBe(false);
  fireEvent.click(screen.getByText("Send"));
  await screen.findByLabelText("Message");
  expect(send.mock.calls.filter(([path]) => path.endsWith("/messages"))).toHaveLength(1);
  expect(send).toHaveBeenCalledWith(
    "/api/assistant-chats",
    expect.objectContaining({ body: expect.stringContaining("x-ai/grok-4.7") }),
  );
});
it.each(assistantIds)("offers an editable %s example", (assistant) => {
  const submit = vi.fn();
  render(<Start submit={submit} />);
  const index = assistantIds.indexOf(assistant);
  fireEvent.click(document.querySelectorAll(".modes button")[index]);
  fireEvent.click(screen.getByText(/^Try this/));
  fireEvent.click(screen.getByText("Send"));
  expect(submit).toHaveBeenCalledWith(expect.objectContaining({ assistant, text: expect.any(String) }));
});
it("closes old streams and isolates drafts when switching chats", async () => {
  session.mockReturnValue({ data: { user } });
  render(<App />);
  fireEvent.click(await screen.findByText("First draft"));
  const input = await screen.findByLabelText("Message");
  fireEvent.change(input, { target: { value: "Private draft" } });
  const first = Feed.latest;
  fireEvent.click(screen.getByText("Second draft"));
  await waitFor(() => expect(first.close).toHaveBeenCalled());
  expect(((await screen.findByLabelText("Message")) as HTMLTextAreaElement).value).toBe("");
  fireEvent.click(screen.getAllByText("First draft")[0]);
  expect(await screen.findByDisplayValue("Private draft")).toBeDefined();
});
it("retains the draft on failure and permits retry", async () => {
  render(<Conversation user="test" id="item0" refresh={vi.fn()} />);
  const input = await screen.findByLabelText("Message");
  fireEvent.change(input, { target: { value: "Retry me" } });
  send.mockResolvedValueOnce(new Response('{"error":"Busy"}', { status: 503 }));
  fireEvent.click(screen.getByLabelText("Send"));
  expect(await screen.findByRole("alert")).toBeDefined();
  expect(screen.getByDisplayValue("Retry me")).toBeDefined();
  fireEvent.click(screen.getByLabelText("Send"));
  await waitFor(() => expect((input as HTMLTextAreaElement).value).toBe(""));
});
it("streams deltas in order", async () => {
  render(<Conversation user="test" id="item0" refresh={vi.fn()} />);
  await screen.findByLabelText("Message");
  act(() => {
    for (const delta of ["Hello", " world"])
      Feed.latest.onmessage?.({ data: JSON.stringify({ type: "assistant_text_delta", payload: { delta } }) });
  });
  expect(screen.getByText("Hello world")).toBeDefined();
});
it("shows reset instructions on expired links", async () => {
  window.history.replaceState(null, "", "/reset-password?error=INVALID_TOKEN");
  render(<App />);
  expect(await screen.findByLabelText("Email")).toBeDefined();
  expect(screen.queryByLabelText("Password")).toBeNull();
});
it("supports both OAuth providers and optional email access", async () => {
  location.hash = "/login";
  render(<App />);
  await screen.findByLabelText("Password");
  social.mockResolvedValue({ error: null });
  for (const name of ["Google", "GitHub"]) {
    fireEvent.click(screen.getByText("Continue with " + name));
    await waitFor(() =>
      expect(social).toHaveBeenCalledWith(expect.objectContaining({ provider: name.toLowerCase() })),
    );
  }
});
it("passes tool choices to a single message and clears them after send", async () => {
  render(<Conversation id="item0" user="test" refresh={vi.fn()} />);
  const input = await screen.findByLabelText("Message");
  const dialog = HTMLDialogElement.prototype;
  const show = dialog.showModal,
    close = dialog.close;
  dialog.showModal = function () {
    this.open = true;
  };
  dialog.close = function () {
    this.open = false;
  };
  try {
    fireEvent.click(screen.getByText("Tools"));
    fireEvent.click(screen.getByText("Web search"));
    fireEvent.click(screen.getByText("Agent team"));
    fireEvent.click(screen.getByText("Done"));
    fireEvent.change(input, { target: { value: "Find news" } });
    fireEvent.click(screen.getByLabelText("Send"));
    await waitFor(() => expect(screen.queryByText("Web search ×")).toBeNull());
    const sent = send.mock.calls.find(([path]) => path.endsWith("/messages"));
    expect(JSON.parse(String(sent?.[1]?.body)).tools).toEqual(["web", "team"]);
  } finally {
    dialog.showModal = show;
    dialog.close = close;
  }
});
