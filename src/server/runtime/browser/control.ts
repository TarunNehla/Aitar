import { setTimeout as sleep } from "node:timers/promises";

/** A disconnected operator can reclaim a paused browser. Only explicit handback resumes automation. */
export class BrowserControl {
  private owners = new Map<string, { token: string; until: number }>();
  private working = new Set<string>();
  private manual = new Set<string>();
  held(id: string) {
    return this.owners.has(id);
  }
  owns(id: string, token: string) {
    return this.owners.get(id)?.token === token;
  }
  heartbeat(id: string, token: string) {
    const lease = this.owners.get(id);
    if (lease?.token === token) lease.until = Date.now() + 30000;
  }
  async take(id: string, token: string) {
    const current = this.owners.get(id);
    if (this.manual.has(id) || (current && current.token !== token && current.until > Date.now()))
      return false;
    this.owners.set(id, { token, until: Date.now() + 30000 });
    while (this.working.has(id) && this.owns(id, token)) {
      this.heartbeat(id, token);
      await sleep(100);
    }
    if (this.owns(id, token)) this.heartbeat(id, token);
    return this.owns(id, token);
  }
  release(id: string, token: string) {
    if (!this.owns(id, token) || this.manual.has(id)) return false;
    this.owners.delete(id);
    return true;
  }
  clear(id: string) {
    this.owners.delete(id);
  }
  async input<T>(id: string, token: string, fn: () => Promise<T>) {
    if (!this.owns(id, token) || this.manual.has(id)) throw Error("Control unavailable");
    this.manual.add(id);
    this.heartbeat(id, token);
    try {
      return await fn();
    } finally {
      this.manual.delete(id);
    }
  }
  async automated<T>(id: string, signal: AbortSignal | undefined, fn: () => Promise<T>) {
    while (this.held(id) || this.working.has(id)) await sleep(150, undefined, { signal });
    signal?.throwIfAborted();
    this.working.add(id);
    try {
      return await fn();
    } finally {
      this.working.delete(id);
    }
  }
}
export const control = new BrowserControl();
