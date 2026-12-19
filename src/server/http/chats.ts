import { config } from "../config.js";
import { extensionIds, type Extension } from "../../shared/extensions.js";
import { randomUUID } from "node:crypto";
import type { Express } from "express";
import { z } from "zod";
import { assistantIds, assistants } from "../../shared/assistants.js";
import {
  defaultThinkingLevelFor,
  modelCatalog,
  resolveThinkingLevel,
  thinkingLevels,
} from "../../shared/models.js";
import * as db from "../db/store.js";
import { containerPool as pool, warmSession } from "../runtime/container-pool.js";
import { activeRuns, executeRun } from "../runtime/agent/agent-runner.js";
import { logger } from "../logger.js";
import { HttpError, allowed, card, owned, owner, param, space } from "./common.js";
import { reply, stopDialogue } from "../dialogue.js";
import { feed } from "./feed.js";
const settings = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  model: z
    .string()
    .refine((id) => modelCatalog.some((m) => m.id === id))
    .optional(),
  thinkingLevel: z.enum(thinkingLevels).optional(),
});
async function warm({ session, repository }: db.SessionRelation) {
  const id = session.id;
  if (repository.assistantKey || pool.get(id) || !(await pool.acquire(id, id, repository.id))) return;
  void warmSession({
    repository,
    sessionId: id,
    chatId: id,
    baseCommit: session.baseCommit,
    headCommit: session.headCommit,
    baseBranch: session.baseBranch || repository.defaultBranch,
  }).catch(() => {
    const slot = pool.get(id);
    if (slot) void pool.drain(slot).catch((err) => logger.warn({ err }, "Warmup cleanup failed"));
  });
}
let dialogues = 0;
const reserving = new Set<string>();
async function dispatch(relation: db.SessionRelation, text: string, tools: Extension[]) {
  const sessionId = relation.session.id;
  if (reserving.has(sessionId)) throw new HttpError(409, "A message is already being submitted.");
  reserving.add(sessionId);
  try {
    const running = await db.getActiveRunForSession(sessionId);
    if (running) {
      if (!activeRuns.has(running.id))
        throw new HttpError(409, "The assistant is starting. Try again shortly.");
      const message = await db.createQueuedUserMessage({ sessionId, runId: running.id, text });
      if (activeRuns.steer(running.id, message.id, text)) return { message, run: running, steering: true };
      await db.deleteQueuedMessage(message.id);
      throw new HttpError(409, "This run has finished. Send your message again.");
    }
    const needsContainer = !relation.repository.assistantKey;
    if (needsContainer) {
      if (!(await pool.acquire(sessionId, sessionId, relation.repository.id, true)))
        throw new HttpError(503, "All coding environments are busy. Try again shortly.");
    } else {
      if (dialogues >= config.MAX_DIALOGUES)
        throw new HttpError(503, "Chat capacity reached. Try again shortly.");
      dialogues++;
    }
    const release = () => {
      if (needsContainer) pool.markRunIdle(sessionId);
      else dialogues--;
    };
    try {
      const result = await db.createUserMessageAndRun({ sessionId, text });
      const task = relation.repository.assistantKey
        ? reply(result.run, relation.repository.assistantKey, tools, relation.repository.ownerUserId)
        : executeRun(result.run, relation);
      void task
        .catch(async (err) => {
          logger.error({ err, sessionId }, "Execution stopped unexpectedly");
          await db.finishRun({
            runId: result.run.id,
            status: "failed",
            error: "Execution stopped unexpectedly.",
          });
        })
        .finally(release)
        .catch((err) => logger.error({ err }, "Could not record run failure"));
      return result;
    } catch (error) {
      release();
      throw error;
    }
  } finally {
    reserving.delete(sessionId);
  }
}
export function chats(app: Express) {
  app.get("/api/sessions", async (req, res) => {
    const items = await db.listSessions(
      owner(req),
      typeof req.query.repositoryId === "string" ? req.query.repositoryId : undefined,
    );
    res.json({
      sessions: items.map((item) => ({ session: card(item.session), repository: space(item.repository) })),
    });
  });
  app.post(["/api/assistant-chats", "/api/repositories/:repo/chats"], async (req, res) => {
    const { model, title, thinkingLevel } = settings.parse(req.body);
    const mode = req.params.repo ? null : z.enum(assistantIds).parse(req.body.assistant);
    const repository = mode
      ? await db.assistantWorkspace(owner(req), mode, assistants[mode].name)
      : allowed(await db.getRepositoryForUser(param(req, "repo"), owner(req)));
    const session = await db.createSession({
      repositoryId: repository.id,
      id: randomUUID(),
      model,
      title: title || "New session",
      thinkingLevel,
      baseBranch: repository.defaultBranch,
    });
    void warm({ session, repository }).catch((err) => logger.warn({ err }, "Warmup unavailable"));
    res.status(201).json({ session: card(session) });
  });
  app.get("/api/sessions/:id", async (req, res) => {
    const { session, repository } = await owned(req);
    const [messages, runs, prs] = await Promise.all([
      db.getActiveBranchMessages(session.id),
      db.listSessionRuns(session.id),
      db.listPullRequests(session.id),
    ]);
    res.json({
      session: card(session),
      repository: space(repository),
      messages,
      runs,
      pullRequests: prs.map(({ title, url, number, state }) => ({ title, url, number, state })),
    });
  });
  app.patch("/api/sessions/:id", async (req, res) => {
    const relation = await owned(req);
    let row = relation.session;
    const patch = settings.parse(req.body);
    if (patch.title) row = await db.updateSessionTitle(row.id, patch.title);
    if (patch.model || patch.thinkingLevel) {
      const model = patch.model || row.defaultModel;
      row = await db.updateSessionModel({
        sessionId: row.id,
        model,
        thinkingLevel: patch.thinkingLevel
          ? resolveThinkingLevel(model, patch.thinkingLevel)
          : defaultThinkingLevelFor(model),
      });
    }
    res.json({ session: card(row) });
  });
  app.post("/api/sessions/:id/warm", async (req, res) => {
    await warm(await owned(req));
    res.json({ status: "ready" });
  });
  app.post("/api/sessions/:id/messages", async (req, res) => {
    const relation = await owned(req);
    const { text, tools } = z
      .object({
        tools: z.array(z.enum(extensionIds)).max(4).default([]),
        text: z.string().trim().min(1).max(100000),
      })
      .parse(req.body);
    if (tools.length && !relation.repository.assistantKey)
      throw new HttpError(400, "Use connectors in a general chat.");
    const submitted = await dispatch(relation, text, tools);
    res.status(202).json(submitted);
  });
  app.get("/api/sessions/:id/events", feed);
  app.post("/api/runs/:id/cancel", async (req, res) => {
    const run = allowed(await db.getRunForUser(param(req, "id"), owner(req)));
    if (["running", "pending"].includes(run.status)) {
      await db.markRunCancelling(run.id);
      if (!stopDialogue(run.id) && !activeRuns.cancel(run.id))
        await db.finishRun({ runId: run.id, status: "cancelled" });
    }
    res.json({ cancelled: true });
  });
}
