import { it, expect, vi } from "vitest";
import { ContainerPool } from "../runtime/container-pool.js";
import { BrowserControl, control } from "../runtime/browser/control.js";

it("waits for the in-flight action, blocks competing tabs, and requires handback", async () => {
  const gate = new BrowserControl();
  const calls: string[] = [];
  let finish!: () => void;
  const action = gate.automated(
    "one",
    undefined,
    () =>
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
  );
  const handoff = gate.take("one", "first");
  finish();
  await action;
  expect(await handoff).toBe(true);
  expect(await gate.take("one", "second")).toBe(false);
  expect(gate.release("one", "second")).toBe(false);
  const pending = gate.automated("one", undefined, async () => {
    calls.push("agent");
  });
  await gate.input("one", "first", async () => {
    calls.push("operator");
  });
  expect(calls).toEqual(["operator"]);
  expect(gate.release("one", "first")).toBe(true);
  await pending;
  expect(calls).toEqual(["operator", "agent"]);
});
it("allows cancellation while paused without executing the pending browser command", async () => {
  const gate = new BrowserControl();
  const controller = new AbortController();
  await gate.take("a", "token");
  const fn = vi.fn();
  const pending = gate.automated("a", controller.signal, fn);
  controller.abort();
  await expect(pending).rejects.toThrow();
  expect(fn).not.toHaveBeenCalled();
});
it("does not reuse an idle slot until its runtime has actually retired", async () => {
  let done!: () => void;
  const pool = new ContainerPool(
    1,
    () =>
      new Promise<void>((resolve) => {
        done = resolve;
      }),
  );
  await pool.acquire("a", "a", "r");
  const pending = pool.acquire("b", "b", "r", true);
  expect(pool.size).toBe(1);
  expect(await pool.acquire("a", "a", "r")).toBe(false);
  expect(await pool.acquire("c", "c", "r")).toBe(false);
  done();
  expect(await pending).toBe(true);
  expect(pool.get("a")).toBeUndefined();
  expect(pool.get("b")?.runActive).toBe(true);
  expect(pool.reapIdle(-1)).toEqual([]);
});
it("preserves runtime accounting on failed eviction and protects manual control", async () => {
  const retire = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValue(undefined);
  const pool = new ContainerPool(1, retire);
  await pool.acquire("z", "z", "r");
  await control.take("z", "operator");
  expect(await pool.acquire("b", "b", "r")).toBe(false);
  expect(pool.reapIdle(-1)).toEqual([]);
  control.release("z", "operator");
  await expect(pool.acquire("b", "b", "r")).rejects.toThrow("offline");
  expect(pool.size).toBe(1);
  const [slot] = pool.reapIdle(-1);
  expect(await pool.drain(slot)).toBe(true);
  expect(pool.size).toBe(0);
});
