import { randomUUID } from "node:crypto";
import express, { type Express, type Request } from "express";
import { z } from "zod";
import { config, githubAppConfigured, githubWebhookConfigured } from "../config.js";
import { createInstallationState, verifyInstallationState } from "../github/installation-state.js";
import { githubApp, installationPageUrl } from "../github/app.js";
import { verifyWebhookSignature, handleWebhookEvent } from "../github/webhook.js";
import { withRepositoryGitAccess } from "../github/repository-access.js";
import * as links from "../db/github-store.js";
import * as db from "../db/store.js";
import { validateRepositoryUrl, workspaceManager as git } from "../runtime/workspace/workspace-manager.js";
import { HttpError, owner, space, param, owned, allowed } from "./common.js";

export function callbacks(app: Express) {
  app.post("/api/github/webhook", express.raw({ type: "*/*", limit: "1mb" }), async (req, res) => {
    if (!githubWebhookConfigured) throw new HttpError(503, "Webhooks disabled");
    const body = Buffer.isBuffer(req.body) ? req.body.toString("utf8") : "";
    if (!body || !(await verifyWebhookSignature({ body, signature: req.get("x-hub-signature-256") })))
      throw new HttpError(401, "Invalid signature");
    let payload: unknown;
    try {
      payload = JSON.parse(body);
    } catch {
      throw new HttpError(400, "Invalid JSON");
    }
    res.json({ outcome: await handleWebhookEvent({ event: req.get("x-github-event") || "", payload }) });
  });
  app.get("/api/github/installations/callback", async (req, res) => {
    const redirect = (params: Record<string, string>) =>
      res.redirect(new URL("/?" + new URLSearchParams(params), config.APP_URL).href);
    const state = verifyInstallationState(String(req.query.state || ""));
    if (!state) return redirect({ github_error: "invalid_state" });
    if (req.query.setup_action === "request") return redirect({ github_error: "pending" });
    const id = Number(req.query.installation_id);
    if (!Number.isSafeInteger(id) || id <= 0) return redirect({ github_error: "missing_installation" });
    try {
      const { installationId, accountId, accountType, accountLogin, repositorySelection, suspended } =
        await githubApp.getInstallation(id);
      const row = await links.upsertGithubInstallation({
        installationId,
        accountId,
        accountType,
        accountLogin,
        repositorySelection,
        status: suspended ? "suspended" : "active",
      });
      await links.linkUserToGithubInstallation({ userId: state.userId, installationId: row.id });
      redirect({ github_installation: String(id) });
    } catch {
      redirect({ github_error: "installation_unavailable" });
    }
  });
}
const number = z.coerce.number().int().positive();
async function installation(req: Request, installationId: number) {
  const record = await links.getGithubInstallationForUser({ userId: owner(req), installationId });
  if (!record) throw new HttpError(403, "GitHub account unavailable");
  if (record.status !== "active") throw new HttpError(409, "Reconnect your GitHub account");
  return record;
}
const source = z.union([
  z.object({ installationId: number, githubRepositoryId: number }),
  z.object({ name: z.string().trim().min(1).max(100), repositoryUrl: z.string().url() }),
]);
export function projects(app: Express) {
  app.get("/api/github/status", (_, res) => {
    res.json({ appConfigured: githubAppConfigured, webhooksConfigured: githubWebhookConfigured });
  });
  app.post("/api/github/installations/start", (req, res) => {
    res.json({ url: installationPageUrl(createInstallationState(owner(req))) });
  });
  app.get("/api/github/installations", async (req, res) => {
    const rows = await links.listGithubInstallationsForUser(owner(req));
    res.json({
      installations: rows.map(({ installationId, accountLogin, status }) => ({
        installationId,
        accountLogin,
        status,
      })),
    });
  });
  app.get("/api/github/installations/:account/repositories", async (req, res) => {
    const record = await installation(req, number.parse(param(req, "account")));
    const rows = await githubApp.listInstallationRepositories(record.installationId);
    res.json({
      repositories: rows.map(({ githubRepositoryId, fullName }) => ({ githubRepositoryId, fullName })),
    });
  });
  app.get("/api/repositories", async (req, res) => {
    res.json({ repositories: (await db.listRepositories(owner(req))).map(space) });
  });
  app.post("/api/repositories", async (req, res) => {
    const data = source.parse(req.body);
    const ownerUserId = owner(req),
      id = randomUUID();
    let info: Parameters<typeof db.createRepository>[0];
    if ("githubRepositoryId" in data) {
      const account = await installation(req, data.installationId);
      const existing = await db.findRepositoryByGithubId({
        ownerUserId,
        githubRepositoryId: data.githubRepositoryId,
      });
      if (existing) {
        res.json({ repository: space(existing) });
        return;
      }
      const available = await githubApp.listInstallationRepositories(account.installationId);
      const repo = available.find((item) => item.githubRepositoryId === data.githubRepositoryId);
      if (!repo) throw new HttpError(404, "Repository unavailable");
      info = {
        id,
        ownerUserId,
        name: repo.name,
        repositoryUrl: repo.cloneUrl,
        defaultBranch: repo.defaultBranch,
        githubCloneUrl: repo.cloneUrl,
        githubFullName: repo.fullName,
        githubInstallationId: account.id,
        githubOwnerLogin: repo.ownerLogin,
        githubPrivate: repo.private,
        githubRepositoryId: repo.githubRepositoryId,
      };
    } else info = { id, ownerUserId, ...data, defaultBranch: "main" };
    try {
      validateRepositoryUrl(info.repositoryUrl);
    } catch {
      throw new HttpError(400, "Use a supported HTTPS repository URL.");
    }
    const draft: db.RepositoryRow = {
      githubCloneUrl: null,
      githubFullName: null,
      githubOwnerLogin: null,
      githubInstallationId: null,
      githubPrivate: false,
      githubRepositoryId: null,
      assistantKey: null,
      githubAccess: "granted",
      lastFetchedAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      ...info,
    };
    const prepared = await withRepositoryGitAccess(
      { repository: draft, userId: ownerUserId },
      (gitEnvironment) =>
        git.prepareRepository({
          repositoryId: id,
          repositoryUrl: info.repositoryUrl,
          defaultBranch: info.githubRepositoryId ? info.defaultBranch : undefined,
          gitEnvironment,
        }),
    );
    const row = await db.createRepository({ ...info, defaultBranch: prepared.defaultBranch });
    await db.updateRepositoryFetched(id);
    res.status(201).json({ repository: space(row) });
  });
  app.get(["/api/sessions/:id/changes", "/api/sessions/:id/changes.patch"], async (req, res) => {
    const { session: s, repository: r } = await owned(req);
    if (r.assistantKey || !s.baseCommit || !s.headCommit) throw new HttpError(409, "No checkout yet");
    const requested = z
      .string()
      .regex(/^[0-9a-f]{40}$/i)
      .optional()
      .parse(req.query.commit);
    const checkpoint = requested
      ? await db.getCheckpointForSession(s.id, requested)
      : await db.getLatestCheckpointForSession(s.id);
    if (requested && !checkpoint) throw new HttpError(404, "Unknown checkpoint");
    const { repository: dir } = await withRepositoryGitAccess(
      { repository: r, userId: owner(req) },
      (gitEnvironment) =>
        git.ensureChatCheckout({
          repositoryId: r.id,
          repositoryUrl: r.repositoryUrl,
          chatId: s.id,
          baseBranch: s.baseBranch,
          baseCommit: s.baseCommit,
          headCommit: s.headCommit,
          gitEnvironment,
        }),
    );
    const end = checkpoint?.checkpointCommit || s.headCommit;
    const start = requested ? await git.parentCommit(dir, end) : checkpoint?.baseCommit || s.baseCommit;
    if (req.path.endsWith(".patch"))
      res
        .attachment("changes.patch")
        .type("text/x-diff")
        .send(await git.patch(dir, start, end));
    else res.json({ changes: await git.codeChanges(dir, start, end) });
  });
  app.get("/api/sessions/:id/artifacts/:artifact", async (req, res) => {
    const file = allowed(await db.getArtifactForUser(param(req, "artifact"), owner(req)));
    if (file.sessionId !== param(req, "id")) throw new HttpError(404, "File unavailable");
    res
      .set({
        "Cache-Control": "private, no-store",
        "Content-Security-Policy": "default-src 'none'; sandbox",
        "X-Content-Type-Options": "nosniff",
      })
      .type(file.mimeType || "application/octet-stream")
      .sendFile(file.storagePath);
  });
}
