import {containerPool} from "./runtime/container-pool.js"
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import express from "express";
import { createApi } from "./api.js";
import { config } from "./config.js";
import { logger, errorForLog } from "./logger.js";
import { closeDatabase } from "./db/client.js";
import { recoverStaleRuns } from "./db/store.js";
import { ensureAskpassHelper } from "./runtime/workspace/git-credentials.js";
import { browserSidecar } from "./runtime/browser/browser-sidecar.js";
import { browserSessions } from "./runtime/browser/browser-session.js";
import { environmentReaper } from "./runtime/workspace/environment-reaper.js";

async function boot() {
  await ensureAskpassHelper();
  await recoverStaleRuns();
  await browserSidecar.sweepOrphans();
  if(config.NODE_ENV==="production")await containerPool.restore().catch(err=>logger.warn({err},"Could not restore sandbox inventory"));
  const server = createApi();
  if (config.NODE_ENV === "production") {
    const root = fileURLToPath(new URL("../client/", import.meta.url));
    server.use(
      "/assets",
      express.static(resolve(root, "assets"), { immutable: true, maxAge: "1y", fallthrough: false }),
    );
    server.use(express.static(root, { index: false }));
    server.get("/{*page}", (_, res) => {
      res.set("Cache-Control", "no-store").sendFile(resolve(root, "index.html"));
    });
  }
  const listener = server.listen(config.PORT, () => {
    environmentReaper.start();
    browserSessions.startIdleReaper();
    logger.info({ port: config.PORT }, "Aitar ready");
  });
  let stopping = false;
  function stop() {
    if (stopping) return;
    stopping = true;
    environmentReaper.stop();
    browserSessions.stopIdleReaper();
    const timer = setTimeout(() => process.exit(1), 15000);
    timer.unref();
    listener.close(() => {
      void closeDatabase().then(
        () => process.exit(0),
        () => process.exit(1),
      );
    });
  }
  process.once("SIGTERM", stop);
  process.once("SIGINT", stop);
}
boot().catch((err) => {
  logger.fatal({ error: errorForLog(err) }, "Aitar failed to start");
  process.exit(1);
});
