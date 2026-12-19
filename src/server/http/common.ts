import type { Request } from "express";
import { authenticatedUser } from "../auth/session.js";
import { getSessionForUser, type Access, type RepositoryRow, type SessionRelation } from "../db/store.js";
export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}
export function allowed<T>(result: Access<T>) {
  if (result.status === "ok") return result.value;
  throw new HttpError(result.status === "forbidden" ? 403 : 404, "This resource is unavailable.");
}
export function owner(req: Request) {
  return authenticatedUser(req).id;
}
export function param(req: Request, key: string) {
  const value = req.params[key];
  if (typeof value !== "string") throw new HttpError(400, "Invalid identifier");
  return value;
}
export async function owned(req: Request) {
  return allowed(await getSessionForUser(param(req, "id"), owner(req)));
}
export function space({ id, name, assistantKey, repositoryUrl }: RepositoryRow) {
  return { id, name, assistantKey, repositoryUrl };
}
export function card({
  id,
  title,
  defaultModel,
  defaultThinkingLevel,
  lastActiveAt,
  headCommit,
  repositoryId,
}: SessionRelation["session"]) {
  return { id, title, defaultModel, defaultThinkingLevel, lastActiveAt, headCommit, repositoryId };
}
