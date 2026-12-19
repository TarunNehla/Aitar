import { control } from "./browser/control.js";
import { browserSessions } from "./browser/browser-session.js";
import { processManager } from "./sandbox/sandbox-processes.js";
import { runProcess } from "./process.js";
import { chatLocation } from "./workspace/workspace-manager.js";
import { getSession } from "../db/store.js";
import { config } from "../config.js";
import { logger } from "../logger.js";
import type { RepositoryRow } from "../db/store.js";
import { updateSessionEnvironment } from "../db/store.js";
import { withRepositoryGitAccess } from "../github/repository-access.js";
import { workspaceManager } from "./workspace/workspace-manager.js";
import { sandbox } from "./sandbox/sandbox.js";

const poolLogger = logger.child({ component: "container-pool" });

interface Slot {
  chatId: string;
  sessionId: string;
  repositoryId: string;
  lastActiveAt: number;
  runActive: boolean;
}

export class ContainerPool {
  private readonly slots = new Map<string, Slot>();

  private draining = new Set<string>();
  constructor(
    private readonly maxSlots: number,
    private readonly retire = retireRuntime,
  ) {}
  get(chatId: string) {
    return this.slots.get(chatId);
  }
  async restore() {
    const result = await runProcess(
      "docker",
      ["ps", "--format", "{{.Names}}", "--filter", "name=^/cloud-agent-"],
      { timeoutMs: 10000 },
    );
    if (result.exitCode !== 0) return;
    for (const name of result.stdout.trim().split("\n")) {
      const id = /^cloud-agent-([a-f0-9-]{36})$/.exec(name)?.[1];
      if (!id) continue;
      const mount = await runProcess(
        "docker",
        [
          "inspect",
          "-f",
          '{{range .Mounts}}{{if eq .Destination "/workspace"}}{{.Source}}{{end}}{{end}}',
          name,
        ],
        { timeoutMs: 5000 },
      );
      if (mount.stdout.trim() !== chatLocation(id).repository) continue;
      const item = await getSession(id);
      if (item && !item.repository.assistantKey)
        this.slots.set(id, {
          chatId: id,
          sessionId: id,
          repositoryId: item.repository.id,
          lastActiveAt: Date.now(),
          runActive: false,
        });
    }
  }
  private idle(slot: Slot) {
    return (
      !slot.runActive &&
      !this.draining.has(slot.chatId) &&
      !warming.has(slot.chatId) &&
      !control.held(slot.chatId)
    );
  }
  async drain(slot: Slot, cleanup?: (s: Slot) => Promise<void>) {
    if (!this.idle(slot) || this.slots.get(slot.chatId) !== slot) return false;
    this.draining.add(slot.chatId);
    try {
      await this.retire(slot.chatId);
      if (cleanup) await cleanup(slot);
      this.slots.delete(slot.chatId);
      return true;
    } finally {
      this.draining.delete(slot.chatId);
    }
  }
  async acquire(chatId: string, sessionId: string, repositoryId: string, active = false): Promise<boolean> {
    if (this.draining.has(chatId)) return false;
    let slot = this.slots.get(chatId);
    if (!slot) {
      while (this.slots.size >= this.maxSlots) {
        const oldest = this.oldestIdle();
        if (!oldest || !(await this.drain(oldest))) return false;
        if (this.slots.has(chatId)) return this.acquire(chatId, sessionId, repositoryId, active);
      }
      slot = { chatId, sessionId, repositoryId, lastActiveAt: Date.now(), runActive: false };
      this.slots.set(chatId, slot);
    }
    if (active) slot.runActive = true;
    slot.lastActiveAt = Date.now();
    return true;
  }
  release(chatId: string): void {
    if (this.slots.delete(chatId)) {
      poolLogger.info({ chatId, slotsUsed: this.slots.size }, "Container slot released");
    }
  }

  touch(chatId: string): void {
    const slot = this.slots.get(chatId);
    if (slot) slot.lastActiveAt = Date.now();
  }

  markRunActive(chatId: string): void {
    const slot = this.slots.get(chatId);
    if (slot) {
      slot.runActive = true;
      slot.lastActiveAt = Date.now();
    }
  }

  markRunIdle(chatId: string): void {
    const slot = this.slots.get(chatId);
    if (slot) {
      slot.runActive = false;
      slot.lastActiveAt = Date.now();
    }
  }

  reapIdle(maxIdleMs: number): Slot[] {
    const now = Date.now();
    const reaped: Slot[] = [];
    for (const slot of this.slots.values()) {
      if (this.idle(slot) && now - slot.lastActiveAt > maxIdleMs) {
        reaped.push(slot);
      }
    }

    return reaped;
  }

  get size(): number {
    return this.slots.size;
  }

  get available(): number {
    return this.maxSlots - this.slots.size;
  }

  private oldestIdle(): Slot | null {
    let oldest: Slot | null = null;
    for (const slot of this.slots.values()) {
      if (!this.idle(slot)) continue;
      if (!oldest || slot.lastActiveAt < oldest.lastActiveAt) oldest = slot;
    }
    return oldest;
  }
}

async function retireRuntime(id: string) {
  await processManager.stopAll(id);
  if (browserSessions.isOpen(id)) await browserSessions.close(id);
  await sandbox.removeContainer(id);
}
export const containerPool = new ContainerPool(config.MAX_CONTAINER_SLOTS);

const warming = new Map<string, Promise<void>>();

export interface WarmSessionInput {
  chatId: string;
  sessionId: string;
  repository: RepositoryRow;
  baseBranch: string;
  baseCommit: string | null;
  headCommit: string | null;
}

export async function warmSession(input: WarmSessionInput): Promise<void> {
  const existing = warming.get(input.chatId);
  if (existing) return existing;

  const task = doWarm(input).finally(() => warming.delete(input.chatId));
  warming.set(input.chatId, task);
  return task;
}

async function doWarm(input: WarmSessionInput): Promise<void> {
  const startedAt = Date.now();
  poolLogger.info({ chatId: input.chatId, sessionId: input.sessionId }, "Warming session");

  await updateSessionEnvironment({ sessionId: input.sessionId, envStatus: "starting" });

  const checkout = await withRepositoryGitAccess({ repository: input.repository }, (gitEnvironment) =>
    workspaceManager.ensureChatCheckout({
      chatId: input.chatId,
      repositoryId: input.repository.id,
      repositoryUrl: input.repository.repositoryUrl,
      baseBranch: input.baseBranch,
      baseCommit: input.baseCommit,
      headCommit: input.headCommit,
      gitEnvironment,
    }),
  );

  await sandbox.ensureContainer(input.chatId, checkout.repository);

  await updateSessionEnvironment({
    sessionId: input.sessionId,
    envStatus: "ready",
    baseCommit: checkout.baseCommit,
    headCommit: checkout.headCommit,
  });

  poolLogger.info(
    { chatId: input.chatId, sessionId: input.sessionId, durationMs: Date.now() - startedAt },
    "Session warmed",
  );
}
