import { it, expect, vi } from "vitest";
import { EventHub } from "../events/event-hub.js";
it("resumes only the current unfinished reply, isolated by chat and run", () => {
  const hub = new EventHub();
  function emit(type: string, delta = "", runId = "r1") {
    hub.publish({
      sessionId: "a",
      runId,
      type,
      payload: { delta },
      sequence: 1,
      id: "e",
      createdAt: "2026-01-01",
    });
  }
  const onEntry = vi.fn();
  const close = hub.subscribe("a", onEntry);
  emit("assistant_text_delta", "First");
  close();
  emit("assistant_text_delta", " post");
  expect(onEntry).toHaveBeenCalledTimes(1);
  expect(hub.snapshot("a")?.text).toBe("First post");
  expect(hub.snapshot("b")).toBeUndefined();
  emit("assistant_message_completed");
  expect(hub.snapshot("a")).toBeUndefined();
  emit("assistant_text_delta", "Second", "r2");
  emit("run_completed");
  expect(hub.snapshot("a")?.text).toBe("Second");
  emit("run_failed", "", "r2");
  expect(hub.snapshot("a")).toBeUndefined();
});
