import type { Request, Response } from "express";
import { eventHub } from "../events/event-hub.js";
import { listEvents } from "../db/store.js";
import type { SessionEvent } from "../../shared/contracts.js";
import { owned } from "./common.js";

export async function feed(req: Request, res: Response) {
  const { session } = await owned(req);
  const live = req.query.live === "1";
  let cursor = Math.max(Number(req.get("last-event-id")) || 0, Number(req.query.after) || 0, 0);
  const buffer: SessionEvent[] = [];
  let catchingUp = !live;
  res.set({
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-store, no-transform",
    "X-Accel-Buffering": "no",
  });
  res.flushHeaders();
  function send(event: SessionEvent) {
    if (res.destroyed || (!event.transient && event.sequence <= cursor)) return;
    if (!event.transient) {
      cursor = event.sequence;
      res.write("id: " + cursor + "\n");
    }
    res.write("data: " + JSON.stringify(event) + "\n\n");
  }
  const unsubscribe = eventHub.subscribe(session.id, (event) =>
    catchingUp ? buffer.push(event) : send(event),
  );
  if (live) {
    const partial = eventHub.snapshot(session.id);
    res.write(
      "data: " + JSON.stringify({ type: "snapshot", payload: { text: partial?.text || "" } }) + "\n\n",
    );
  }
  const pulse = setInterval(() => res.write(": pulse\n\n"), 15000);
  res.once("close", () => {
    clearInterval(pulse);
    unsubscribe();
  });
  while (catchingUp && !res.destroyed) {
    const page = await listEvents(session.id, cursor, 500);
    page.forEach(send);
    if (page.length < 500) catchingUp = false;
  }
  buffer.forEach(send);
  if (!res.destroyed) res.write("event: ready\ndata: {}\n\n");
}
