import { setTimeout as sleep } from "node:timers/promises";
import { type Express } from "express";
import { z } from "zod";
import { config } from "../config.js";
import { browserSessions as browsers } from "../runtime/browser/browser-session.js";
import { control } from "../runtime/browser/control.js";
import { prepareNavigation } from "../runtime/browser/browser-url.js";
import { containerPool as pool, warmSession } from "../runtime/container-pool.js";
import { HttpError, owned } from "./common.js";
import { publishTransient } from "../events/event-writer.js";

const operations = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("excerpt") }),
  z.object({ kind: z.literal("take") }),
  z.object({ kind: z.literal("release") }),
  z.object({ kind: z.literal("close") }),
  z.object({ kind: z.literal("navigate"), url: z.string().trim().min(1).max(3000) }),
  z.object({ kind: z.literal("click"), x: z.number().min(0).lt(1), y: z.number().min(0).lt(1) }),
  z.object({
    kind: z.literal("key"),
    key: z.enum([
      "Enter",
      "Backspace",
      "Tab",
      "Escape",
      "ArrowUp",
      "ArrowDown",
      "ArrowLeft",
      "ArrowRight",
      "Space",
      "Delete",
    ]),
  }),
  z.object({ kind: z.literal("back") }),
  z.object({ kind: z.literal("text"), text: z.string().min(1).max(2000) }),
  z.object({ kind: z.literal("wheel"), amount: z.number().int().min(-1600).max(1600) }),
]);
const previews = new Set<string>();
export function browserRoutes(app: Express) {
  const path = "/api/sessions/:id/browser";
  app.get(path, async (req, res) => {
    const {
      session: { id },
    } = await owned(req);
    const token = z.string().uuid().parse(req.get("x-aitar-operator"));
    res.set({
      "Content-Type": "application/x-ndjson",
      "Cache-Control": "private, no-store, no-transform",
      "X-Accel-Buffering": "no",
    });
    res.flushHeaders();
    const until = Date.now() + 30000;
    while (!res.destroyed && Date.now() < until) {
      if (!browsers.isOpen(id)) {
        res.end('{"open":false}\n');
        return;
      }
      if (!previews.has(id) && !res.writableNeedDrain) {
        previews.add(id);
        try {
          const frame = await browsers.interactive(id, "frame");
          control.heartbeat(id, token);
          if (control.owns(id, token)) pool.touch(id);
          res.write(JSON.stringify({ ...frame, open: true, mine: control.owns(id, token) }) + "\n");
        } catch {
          res.end('{"open":false}\n');
          return;
        } finally {
          previews.delete(id);
        }
      }
      await sleep(control.owns(id, token) ? 450 : 1250);
    }
    res.end();
  });
  app.post(path, async (req, res) => {
    if (!config.BROWSER_ENABLED) throw new HttpError(503, "Browser is disabled");
    if (req.get("origin") && !config.TRUSTED_ORIGINS.includes(req.get("origin")!))
      throw new HttpError(403, "Wrong origin");
    const { session, repository } = await owned(req);
    const id = session.id;
    const token = z.string().uuid().parse(req.get("x-aitar-operator"));
    const command = operations.parse(req.body);
    const denied = new HttpError(409, "Browser is controlled elsewhere. Try again after 30 seconds.");
    if (command.kind === "take") {
      if (!(await control.take(id, token))) throw denied;
      try {
        if (!browsers.isOpen(id)) {
          if (!repository.assistantKey) {
            if (!(await pool.acquire(id, id, repository.id)))
              throw new HttpError(503, "No coding environment available.");
            await warmSession({
              chatId: id,
              sessionId: id,
              repository,
              baseBranch: session.baseBranch,
              baseCommit: session.baseCommit,
              headCommit: session.headCommit,
            });
          }
          await browsers.openForOperator(id, Boolean(repository.assistantKey));
        }
      } catch {
        control.release(id, token);
        throw new HttpError(503, "Browser could not start. Check available slots or try again shortly.");
      }
    } else if (command.kind === "release") {
      if (!control.release(id, token)) throw denied;
    } else {
      if (!control.owns(id, token)) throw denied;
      try {
        const output = await control.input(id, token, async () => {
          if (command.kind === "excerpt") return browsers.interactive(id, "snapshot");
          if (command.kind === "close") {
            await browsers.close(id);
            return;
          }
          if (command.kind === "navigate") {
            const target = prepareNavigation(command.url);
            if (target.translated && repository.assistantKey) throw Error("No code workspace");
            await browsers.interactive(id, "navigate", { url: target.requestUrl });
          } else await browsers.interactive(id, "input", command);
        });
        if (output) {
          res.json(output);
          return;
        }
      } catch {
        throw new HttpError(409, "Browser action failed. Check the page and try again.");
      }
    }
    if (["take", "release", "close"].includes(command.kind))
      publishTransient(id, null, "browser_action", { action: command.kind });
    res.json({ ok: true });
  });
}
