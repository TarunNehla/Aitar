import { useEffect, useRef, useState } from "react";
import { createAuthClient } from "better-auth/react";
import type { MessageView } from "../shared/contracts";
import type { AssistantId } from "../shared/assistants";
import type { ThinkingLevel } from "../shared/models";

export const identity = createAuthClient({ basePath: "/api/auth" });
export type Space = { id: string; name: string; assistantKey?: AssistantId | null };
export type Chat = {
  session: {
    id: string;
    title: string;
    defaultModel: string;
    defaultThinkingLevel: ThinkingLevel;
    headCommit?: string;
  };
  repository: Space;
};
export type Transcript = Chat & {
  messages: MessageView[];
  runs: { id: string; status: string; error?: string }[];
  pullRequests: { url: string; title: string }[];
};
export function problem(error: unknown) {
  return error instanceof Error ? error.message : "Something went wrong. Please try again.";
}
export async function request<T>(
  path: string,
  body?: unknown,
  method = body === undefined ? "GET" : "POST",
  signal?: AbortSignal,
): Promise<T> {
  const response = await fetch("/api/" + path, {
    method,
    signal,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const value = await response.json().catch(() => null);
  if (!response.ok || !value) throw new Error(value?.error || "The server could not complete this request.");
  return value;
}
export function useResource<T>(path: string) {
  const [value, set] = useState<T>();
  const [error, fail] = useState("");
  const [version, tick] = useState(0);
  const reload = () => tick((v) => v + 1);
  const current = useRef(path);
  useEffect(() => {
    if (current.current !== path) {
      current.current = path;
      set(undefined);
    }
    fail("");
    if (!path) return;
    const controller = new AbortController();
    request<T>(path, undefined, "GET", controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) set(data);
      })
      .catch((e) => {
        if (!controller.signal.aborted) fail(problem(e));
      });
    return () => controller.abort();
  }, [path, version]);
  return { value: current.current === path ? value : undefined, error, reload };
}
export function read(key: string) {
  try {
    return sessionStorage.getItem("studio/" + key) || "";
  } catch {
    return "";
  }
}
export function save(key: string, value: string) {
  try {
    if (value) sessionStorage.setItem("studio/" + key, value);
    else sessionStorage.removeItem("studio/" + key);
    return true;
  } catch {
    return false;
  }
}
export function go(path: string) {
  location.hash = path;
}
