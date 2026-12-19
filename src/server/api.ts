import {browserRoutes} from "./http/browser.js";
import express, { type ErrorRequestHandler } from "express";
import { toNodeHandler } from "better-auth/node";
import { ZodError } from "zod";
import { auth } from "./auth/auth.js";
import { requireAuthentication } from "./auth/session.js";
import { emailPasswordAuthConfigured } from "./config.js";
import { httpLogger, errorForLog, logger } from "./logger.js";
import { callbacks, projects } from "./http/projects.js";
import { chats } from "./http/chats.js";
import { HttpError } from "./http/common.js";

const errors: ErrorRequestHandler = (err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
  if (err instanceof ZodError || err?.type === "entity.parse.failed")
    return res.status(400).json({ error: "Check the submitted fields." });
  if (err?.type === "entity.too.large") return res.status(413).json({ error: "This request is too large." });
  logger.error({ error: errorForLog(err), path: req.path }, "Request failed");
  res.status(500).json({ error: "Unable to complete the request. Try again shortly." });
};
export function createApi() {
  const app = express();
  app.disable("x-powered-by");
  app.use(httpLogger);
  app.get("/api/health", (_, res) => {
    res.json({ ok: true });
  });
  app.get("/api/auth-methods", (_, res) => {
    res.json({ emailPassword: emailPasswordAuthConfigured });
  });
  app.all("/api/auth/*path", toNodeHandler(auth));
  callbacks(app);
  app.use("/api", requireAuthentication, express.json({ limit: "1mb" }), (_, res, next) => {
    res.set("Cache-Control", "private, no-store");
    next();
  });
  projects(app);
  chats(app);
  browserRoutes(app);
  app.use("/api", (_, res) => {
    res.status(404).json({ error: "Unknown route." });
  });
  app.use(errors);
  return app;
}
