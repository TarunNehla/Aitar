# Tools and runtime operations

Choose **Tools** on the signed-in home screen or in an everyday conversation. Selections apply to one submitted message. A new empty conversation starts with tools off. Each tool returns a visible result alongside the assistant response. Results are stored in the chat and shared with the selected answering model.

| Tool | Input and scope |
|---|---|
| Web search | The current question, limited to 6,000 characters. Uses [OpenRouter server tools](https://openrouter.ai/blog/agentic-web-tools/) with Exa and a cumulative four-result limit. A response without citations or search usage is marked unverified. |
| Wikipedia | The first 240 characters as an English Wikipedia search. Up to four snippets with article links. Short keyword queries work best. |
| GitHub | Up to 40 repository names, visibility and default branches across up to three active GitHub App installations linked to this user. Connect via Code. No file contents or tokens go to the model. |
| Agent team | A planner and an independent reviewer run concurrently on the first 6,000 characters of the current question. The main assistant combines their answers. Neither specialist has tools, delegation rights, previous messages or connector results. |

Search and team calls consume additional OpenRouter credits. The backend estimates a half-run allowance for extra calls, checks reported charges before synthesis and caps specialist output at 1,400 tokens each. This is an estimate, not a hard billing ceiling. Provider-side spending limits are still important. Aborting a request cannot reverse an incurred charge.

## Extending the catalog

Add an explicit ID, label and disclosure in `src/shared/extensions.ts`, a read-only handler in `src/server/extensions.ts`, and an icon in `src/client/Tools.tsx`. Validate response shapes and URLs, scope queries to the authenticated owner, propagate cancellation and bound requests and output. Treat returned content as untrusted. Arbitrary third-party code and user-supplied MCP URLs are not loaded. For a future remote MCP connector, follow the [MCP authorization specification](https://modelcontextprotocol.io/specification/2025-11-25/basic/authorization) and isolate tokens per resource and user.

## Interactive browser

Build the controller image with `./scripts/build-browser-image.sh` on each Docker worker after changing the controller. The app and browser image ship separately. Use **Browser → Start browser** in chat. The coding agent also opens the panel on navigation. General chat opens a standalone browser without a checkout. Only an explicit excerpt or typed chat message shares page text in general chat.

In a coding chat, **Take control** waits for the current browser action to finish and blocks subsequent browser tools. Other agent work may continue. Click a field in the image, type in the input below it and press **Type**. Choose **Return to agent** to resume browser tools. The agent can then see the page and use the signed-in session. Keep sensitive data out of the workspace. **End session** closes the disposable browser. Hiding the pane leaves control unchanged. If the controlling tab disconnects, another tab of the same account can reclaim it after 30 seconds. Idle expiry discards the browser, including cookies. Frames use short authenticated streams and are not saved as artifacts. Explicit coding-agent screenshot calls still create artifacts.

## Capacity

One backend owns a Docker host. `MAX_CONTAINER_SLOTS` limits coding environments, `MAX_BROWSER_SLOTS` limits Chromium sessions and `MAX_DIALOGUES` limits concurrent general chat runs. Defaults are 2, 2 and 8. Each general chat can fan out to at most two concurrent model calls. In production, startup restores matching running sandbox containers only when the expected bind mount and database record agree. Idle capacity is reclaimed before a replacement can start. Active runs, warmups and manually controlled browsers are protected. Pressure eviction preserves the checkout. The idle reaper can also discard clean, mirrored checkouts.

Do not run multiple independent app replicas against the same Docker host. Run recovery, browser leases, live events and slot tracking are process-local. Before scaling out, separate the API from Docker access, queue work with transactional claims and expiring leases, route browser streams to their owning worker, move snapshots to shared storage and replace process-local events with a broker. Evaluate [Kubernetes Agent Sandbox](https://github.com/kubernetes-sigs/agent-sandbox) for isolated workers and warm pools once demand justifies a cluster. Never reuse a populated browser profile across users.
