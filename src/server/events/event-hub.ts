import type { SessionEvent } from "../../shared/contracts.js";
type Sink = (entry: SessionEvent) => void;
type PartialReply = { runId: string | null; text: string };

/** Only unfinished replies live in memory. A subscriber can resume after a tab switch. */
export class EventHub {
  private channels = new Map<string, Set<Sink>>();
  private partials = new Map<string, PartialReply>();
  private prune(id: string) {
    this.partials.delete(id);
  }
  subscribe(id: string, handle: Sink) {
    let channel = this.channels.get(id);
    if (!channel) {
      channel = new Set();
      this.channels.set(id, channel);
    }
    channel.add(handle);
    return () => {
      channel.delete(handle);
      if (!channel.size && this.channels.get(id) === channel) this.channels.delete(id);
    };
  }
  snapshot(id: string) {
    return this.partials.get(id);
  }
  publish(entry: SessionEvent) {
    const { sessionId: id, type, runId } = entry;
    const current = this.partials.get(id);
    if (type === "assistant_text_delta") {
      const previous = current?.runId === runId ? current.text : "";
      this.partials.set(id, { runId, text: (previous + String(entry.payload.delta ?? "")).slice(-250000) });
    } else if (
      type === "run_started" ||
      (current?.runId === runId &&
        ["run_failed", "run_completed", "assistant_message_completed"].includes(type))
    ) {
      this.prune(id);
    }
    this.channels.get(id)?.forEach((handle) => handle(entry));
  }
}
export const eventHub = new EventHub();
