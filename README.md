# Aitar

Start with a question, draft, plan or second opinion. Select a model such as Grok 4.7 or use the server default. A guest draft stays in session storage in that tab until the chat opens. Review it in the composer before sending.

Everyday assistants use the same authenticated chat history, streaming and run budgets as coding sessions. Each assistant has a per-user workspace identified by a non-null assistant key. General chat starts without Git or Docker. Enable tools for a single message or start a standalone browser on demand. See [tools and runtime operations](docs/tools.md). Migration 0004 leaves existing repositories unchanged.

Choose **Code** for coding. Each coding chat owns an independent checkout and sandbox environment.

Pi Agent Core runs coding tasks. Everyday assistants use the streaming OpenRouter adapter without the coding agent.

OpenRouter provides the language model.

Neon Postgres stores sessions, messages, runs, tools, events, checkpoints, and pull request metadata.

Docker isolates repository commands.

## Features

- Google, GitHub, and optional email and password sign-in, with verified email and password reset.
- Persistent repositories and chat sessions.
- Branching message history through parent message IDs.
- Live assistant, tool, command, and file events through SSE.
- A standard tool set built on the `@earendil-works/pi-coding-agent` factories: `read`, `edit`, `write`, `grep`, `find`, `ls`, `bash`.
- `start_process`, `process_logs`, and `stop_process` for dev servers and watchers.
- `browser_navigate`, `browser_snapshot`, `browser_click`, `browser_type`, `browser_select`, `browser_press`, `browser_scroll`, `browser_wait`, `browser_screenshot`, `browser_console`, and `browser_close` drive a real Chromium browser in a per-chat sidecar started on first use.
- `create_pull_request`, the only path that pushes to GitHub, running entirely on the backend.
- Every agent file operation and command runs inside the chat's container, with the repository at `/workspace`.
- Docker CPU, memory, process, capability, disk, and time limits applied as invisible platform boundaries.
- Outbound internet in containers by default. No chat permission prompts.
- One detached-HEAD local clone per chat, created the first time the agent needs the repository.
- Git checkpoint commits at the end of each run.
- Diffs generated from Git on demand instead of stored patch artifacts.
- Postgres session locking keeps concurrent submissions from starting two runs.
- Run cancellation, token totals, model cost, and worker leases.

## Requirements

- Node.js 22 or newer.
- pnpm.
- Docker. The `SANDBOX_IMAGE` needs a POSIX shell, coreutils, GNU grep, and find. The default `node:22-bookworm` has all of them.
- The browser image, built once with `./scripts/build-browser-image.sh`, if browser tools are enabled.
- A Neon Postgres database.
- An OpenRouter API key.

## Setup

1. Copy `.env.example` to `.env`.

2. Add the Neon connection string.

3. Add the OpenRouter API key.

4. Install dependencies.

```sh
pnpm install
```

5. Add a Better Auth secret.

```sh
openssl rand -base64 32
```

Set the value as `BETTER_AUTH_SECRET`.

6. Add the Google and GitHub sign-in credentials described in [Authentication](#authentication).

7. Set `EMAIL_PASSWORD_AUTH_ENABLED`, `RESEND_API_KEY`, and `AUTH_EMAIL_FROM` if you want email and password sign-in. See [Email and password configuration](#email-and-password-configuration).

8. Add the GitHub App credentials described in [GitHub App](#github-app) if you need private repositories.

9. Apply the database schema.

```sh
pnpm db:migrate
```

10. Start the application.

```sh
pnpm dev
```

Open `http://localhost:5173`.

## Browser tools

The agent drives a real Chromium browser to run the application, navigate the interface, test user flows, read console errors, and capture screenshots.

Build the browser image once. Chats never download a browser.

```sh
./scripts/build-browser-image.sh
```

Nothing runs until the agent calls a browser tool. The first call creates a private Docker network for the chat, attaches the chat container to it under the `workspace` alias, starts the sidecar, and launches Chromium. A chat that never browses uses no browser memory or CPU.

The sidecar is removed after `BROWSER_IDLE_MINUTES` of browser inactivity, when the agent calls `browser_close`, when the chat environment is evicted, and on backend startup for anything a previous process left behind.

An application the agent intends to open must listen on `0.0.0.0`, because the browser runs beside the chat container rather than inside it. The agent still passes ordinary `http://localhost:3000` URLs; the backend routes them.

Screenshots appear inline in the chat as thumbnails and open full size through an authenticated route. They survive the sidecar. Set `BROWSER_ENABLED=false` to remove the browser tools entirely.

## Model routing

Each chat carries its own model and thinking level, both chosen from the composer and stored on the session. `OPENROUTER_MODEL` is only the starting point for a chat that names neither.

| Model | Thinking levels | Default |
| --- | --- | --- |
| `z-ai/glm-5.3` | low, high, max | max |
| `z-ai/glm-5.3-flash` | low, high, max | max |
| `google/gemini-3.8-flash` | low, medium, high | medium |
| `google/gemini-3.5-flash-lite` | minimal, low, medium, high | minimal |
| `deepseek/deepseek-v4-flash-0731` | off, low, high, max | high |

The levels come from the `reasoning` block OpenRouter publishes per model, so every level offered is one the upstream provider accepts. Only DeepSeek can switch reasoning off; the rest require it. A level a model does not accept resolves to the nearest one it does, reaching up before down. Add a model by extending `modelCatalog` in `src/shared/models.ts`, which the composer, the setup form, and the API all validate against.

OpenRouter then picks one of its upstream inference providers for the chosen model.

The provider table on an OpenRouter model page is informational. A provider is chosen only with the `provider` field on the request body, which the backend adds when `OPENROUTER_PROVIDERS` names one.

| Variable | Meaning |
| --- | --- |
| `OPENROUTER_PROVIDERS` | Comma-separated provider slugs, most preferred first. Empty by default, which leaves routing to OpenRouter. |
| `OPENROUTER_ALLOW_FALLBACKS` | `true` treats that list as a preference order and permits other providers. `false` pins requests to it and fails when none can serve the model. Defaults to `true`, matching OpenRouter. |

By default no `provider` field is sent, so OpenRouter routes each request itself:

```json
{
  "model": "z-ai/glm-5.3-flash",
  "messages": []
}
```

Set `OPENROUTER_PROVIDERS=baseten` to prefer one, so every request carries:

```json
"provider": { "order": ["baseten"], "allow_fallbacks": true }
```

Add `OPENROUTER_ALLOW_FALLBACKS=false` to force that provider and refuse every other:

```json
"provider": { "only": ["baseten"], "allow_fallbacks": false }
```

A pinned provider that does not serve the selected model fails the request instead of silently routing elsewhere. Check the model's provider list on OpenRouter before pinning, and use the Request Builder under Provider Preferences to try a combination first.

Each run logs the routing it used under `providerRouting`.

## Conversation context

Everyday chat sends recent complete turns within a conservative byte budget. Full transcripts stay in Postgres. Older messages outside the budget are excluded from inference.

### Coding context compaction

A long chat outgrows the model context window. Before every model request the backend estimates the whole context it is about to send, including the system prompt, tool definitions, attachments and any earlier summary, and compacts first when that estimate reaches the limit.

Compaction keeps the recent **user requests** verbatim and folds everything else into a summary. Requests are taken newest first until the token budget is spent, and the newest one is always kept however large it is. Assistant replies, reasoning, tool calls and tool results are never part of that recent section; they survive only through the summary, which also means a tool call can never be separated from its result. The next request carries fresh system instructions, fresh tool definitions, freshly read repository state, the summary, the preserved requests, and any history the chat has gained since the last compaction.

| Variable | Meaning |
| --- | --- |
| `CONTEXT_COMPACTION_THRESHOLD_PERCENT` | Percentage of the model context window at which compaction starts. Defaults to `90`. |
| `CONTEXT_COMPACTION_HARD_TOKEN_LIMIT` | Optional absolute token ceiling. The effective limit is the lower of the two. |
| `CONTEXT_COMPACTION_KEEP_RECENT_TOKENS` | Token budget for the preserved user requests. Defaults to `20000`. |
| `CONTEXT_WINDOW_FALLBACK_TOKENS` | Context window used only when OpenRouter reports no context length for the run's model. Empty by default, so such a run fails instead of being sized against a guess. |

The window itself comes from the selected model's `context_length` in the OpenRouter models API and is cached beside its modality metadata. No other model's window is ever substituted.

Each compaction writes a row to `context_snapshots`: the summary, the previous snapshot, the oldest preserved request, the newest message the snapshot covers, the model, the reason, the prompt version, the tokens before and after, and the summariser's own usage and cost, which is also charged to the run. A later compaction updates the previous summary with only the messages added since it, rather than re-reading the conversation from the beginning.

The transcript itself is never rewritten. Messages stay in Postgres and the console keeps showing all of them; only the context sent to the model is replaced. Resuming a chat loads the newest snapshot that belongs to the active message branch, so a snapshot written on an abandoned branch is never reused. A failed summarisation keeps the previous context and snapshot untouched, and a context-overflow error from OpenRouter compacts and retries the interrupted request once before the run fails.

## Interface

Every screen follows [`docs/ui-guidelines.md`](docs/ui-guidelines.md): minimal text, one clear heading, one obvious primary action, and meaningful icons. Read it before adding a screen or writing user-facing copy.

The client uses React, Lucide, native dialogs and a single stylesheet in `src/client/styles.css`.

## Authentication

Better Auth owns sign-in, sessions, and account linking.

Users sign in with Google, with GitHub, or with an email address and a password. Every method maps to one internal user.

Sessions are stored in Neon in the `auth_sessions` table and carried in a secure, HttpOnly, SameSite=Lax cookie.

No authentication token is ever written to `localStorage` or `sessionStorage`.

Session cookie caching is disabled so revoking a session takes effect immediately.

Account linking is explicit. Signing in with a second provider does not merge accounts, even when the email address matches. An authenticated user connects the second provider from the account menu, and only when both providers report the same email address.

Provider tokens live only in the Better Auth `accounts` table and are encrypted with `account.encryptOAuthTokens`.

### Email and password configuration

Email and password sign-in is off until a deployment turns it on, because verification and reset links are useless without a way to send mail.

```env
EMAIL_PASSWORD_AUTH_ENABLED=true
RESEND_API_KEY=re_...
AUTH_EMAIL_FROM=Aitar <no-reply@your-domain>
```

Setting `EMAIL_PASSWORD_AUTH_ENABLED=true` without both other values fails startup with a configuration error rather than accepting sign-ups it cannot verify. `AUTH_EMAIL_FROM` accepts a bare address or the `Display Name <address>` form.

To create the key, sign in to Resend, open API keys, and create one with sending permission. Add your domain under Domains and publish the DKIM, SPF, and return-path records Resend generates. Wait for the domain to read as verified before pointing `AUTH_EMAIL_FROM` at it; mail from an unverified domain is rejected.

`RESEND_API_KEY` is server-only. It is never sent to the browser, and the Authorization header carrying it is redacted from logs.

Passwords are hashed by Better Auth with scrypt and stored in `accounts.password` on the `credential` account. No password is ever stored on the `users` row, sent to an agent container, or written to a log, an event, or the chat history.

### Verification and password reset

Signing up creates no session. Better Auth emails a verification link, and the screen reports the same generic result whether or not the address already has an account, so signup cannot be used to discover who is registered.

Signing in with an unverified address sends a fresh verification link and refuses the session. The sign-in screen also offers a manual resend.

Verification and reset links expire after one hour. A reset link can be used once. Completing a reset revokes every other session for that user.

Sign-in reports one message for an unknown address and for a wrong password, and password reset reports one message for every address, so neither reveals who has an account.

### Existing Google and GitHub users

An account created through Google or GitHub has no password. Its owner adds one with **Forgot password**: the emailed link proves control of the address, and Better Auth then adds a `credential` account to the existing user.

This creates no second user row and no second Aitar account. Google and GitHub sign-in keeps working alongside the new password.

Explicit account linking is unchanged. Neither provider is a trusted provider, and no account is merged on matching email text alone.

### Rate limits

Better Auth's built-in rate limiting is enabled in production and stores counters in memory, which suits the single-backend V0. Running more than one backend instance needs shared storage before these limits mean anything.

Sign-in, sign-up, verification resend, password reset requests, password reset, and password change are each capped well below the framework defaults. A capped request answers `429` with an `X-Retry-After` header, and the interface reports how long to wait.

Client IPs come from Better Auth's default resolution. No forwarded-IP header is trusted beyond that; configure `advanced.ipAddress` only once a real reverse proxy in front of Aitar sets one.

### Secrets

`BETTER_AUTH_SECRET`, `RESEND_API_KEY`, `GOOGLE_CLIENT_SECRET`, `GITHUB_CLIENT_SECRET`, `GITHUB_APP_PRIVATE_KEY`, and `GITHUB_WEBHOOK_SECRET` are server-only. None is exposed to the frontend, and all are redacted from logs.

Production must serve Aitar over HTTPS. `APP_URL` is rejected at startup if it is not HTTPS in production, and session cookies are only marked `Secure` there.

### Google configuration

Create an OAuth client in the Google Cloud console under APIs and services, Credentials, OAuth client ID, Web application.

Request identity scopes only. Cloud Agents never asks for Drive, Gmail, or any other Google API scope.

| Setting | Value |
| --- | --- |
| Authorised JavaScript origin | `http://localhost:5173` in development, `https://your-domain` in production |
| Authorised redirect URI | `http://localhost:5173/api/auth/callback/google` in development |
| Authorised redirect URI | `https://your-domain/api/auth/callback/google` in production |

Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.

### GitHub sign-in configuration

GitHub sign-in is identity only. It never grants repository access.

Use the same GitHub App that provides repository access, and enable its user authorisation flow.

| Setting | Value |
| --- | --- |
| Callback URL | `http://localhost:5173/api/auth/callback/github` in development |
| Callback URL | `https://your-domain/api/auth/callback/github` in production |
| Account permission | Email addresses: Read-only |

Set `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET` from the app's OAuth credentials.

Signing in with GitHub is separate from installing the GitHub App on a repository. Signing in identifies the user; the installation described below is what grants repository access. Neither implies the other, and a user who signs in with an email address and a password still installs the app to connect a repository.

## GitHub App

Private repository access uses a GitHub App installation, never a user token.

Create the app under Settings, Developer settings, GitHub Apps.

| Setting | Value |
| --- | --- |
| Homepage URL | `https://your-domain` |
| Callback URL | `https://your-domain/api/auth/callback/github` |
| Setup URL | `https://your-domain/api/github/installations/callback` |
| Redirect on update | Enabled |
| Webhook URL | `https://your-domain/api/github/webhook` |
| Webhook secret | The value of `GITHUB_WEBHOOK_SECRET` |
| Repository permission | Contents: Read and write |
| Repository permission | Pull requests: Read and write |
| Repository permission | Metadata: Read-only |
| Account permission | Email addresses: Read-only |
| Subscribed events | Installation, Installation repositories |

These three repository permissions are the complete set Cloud Agents uses. Contents write and pull requests write exist only so `create_pull_request` can push the chat's checkpoint commit and open its pull request. Nothing else is requested.

Changing permissions on an existing GitHub App is a manual step: update the app under Settings, Developer settings, GitHub Apps, Permissions and events, then accept the new permissions on every existing installation. GitHub emails installation owners a review request, and the app keeps the old permissions on an installation until its owner approves. Token minting for a pull request fails with a clear error until that approval lands.

Every token is minted per operation, scoped to the single repository, and requested with exactly the permissions that operation needs: read-only contents for fetching, and the write set above only for `create_pull_request`.

Set `GITHUB_APP_ID`, `GITHUB_APP_SLUG`, `GITHUB_APP_PRIVATE_KEY`, and `GITHUB_WEBHOOK_SECRET`. The private key may be pasted with literal `\n` escapes.

### Connection flow

1. An authenticated user starts the connection from the repository dialog.
2. The backend issues a short-lived signed state bound to that user.
3. GitHub shows the installation page and the user picks repositories.
4. GitHub redirects to the setup URL, the backend validates the state, and stores the installation metadata.
5. The backend associates the installation with the user, so one installation can serve several users.
6. The user picks a repository, and the normal repository preparation and chat creation continue.

Webhook deliveries keep installation and repository availability current. Signatures are verified with `X-Hub-Signature-256` before the payload is read, and handling is idempotent.

### Installation tokens

The GitHub App ID and private key are the only stored GitHub credentials.

When Git needs a private repository, the backend confirms the user may use the installation, then mints an installation token scoped to that one repository with read-only contents.

The token is passed to the host-side Git child process through a fixed `GIT_ASKPASS` helper that reads it from the child environment. The helper lives in `WORKSPACE_ROOT/credentials`, outside every agent-writable checkout.

The token is never persisted, never placed in a remote URL or `.git/config`, never passed as a process argument, never given to a container, and never returned to the browser. `GIT_TERMINAL_PROMPT=0` keeps Git from prompting, and the credential material is cleared in a `finally` block.

## Ownership

Every repository has a required owner. Chats, runs, events, checkpoints, pull requests, and artifacts inherit access through their repository.

Requests without a session get `401`. Requests for another user's data get `403`. Authorisation is enforced in the backend queries, not in the frontend.

Deleting a user cascades to their repositories and everything below them.

Validate the schema against a scratch schema at any time:

```sh
pnpm db:validate
```

## Pull requests

`create_pull_request` is a backend tool. It never runs in Docker and the container never sees a GitHub token.

The model supplies only a title, an optional body, and an optional draft flag. The backend derives the repository, installation, base branch, remote branch, checkout path, and checkpoint commit from the chat itself, so the model cannot target another repository or head branch.

The tool verifies repository ownership, writes a final Git checkpoint, mints a short-lived installation token, pushes that exact checkpoint commit to a remote branch, and creates the pull request through the GitHub API. Calling it again reuses the same remote branch and returns the existing pull request instead of opening a second one.

Publishing is the only moment a chat gets a branch. The name is derived from the first request and a short chat-id suffix, such as `agent/fix-login-screen-78a2a00d`, and no model is asked to choose it. The commit is pushed straight from the checkpoint SHA, so the branch and the checkpoint always name the same commit and the branch is never checked out locally.

Neon stores only the number, URL, state, draft flag, title, both branch names, and the published commit.

There is no generic push tool. The agent may run local Git through `bash`, but every authenticated push goes through this tool.

## Development reset

Testing state is disposable. The reset command clears this application's data and rebuilds the schema from the current definitions.

```sh
pnpm dev:reset:plan   # print the exact scope, change nothing
pnpm dev:reset        # print the scope, then clear it
```

It prints the database host, database name, schema, and every table it will drop; each directory under `WORKSPACE_ROOT` it will remove; and every `cloud-agent-*` container it will delete. Only tables this application owns are dropped, and no other database, schema, or role is touched.

The workspace root is verified before anything is deleted. The command refuses to run when it is empty, contains an unresolved variable, is not absolute, is the filesystem root, is the home directory, is fewer than two path segments deep, or is or contains the Cloud Agents source repository. It never runs with `NODE_ENV=production`.

## Logging

The backend writes structured operational logs to standard output.

Development uses readable Pino output when `LOG_PRETTY=true`.

Production uses JSON output when `LOG_PRETTY=false`.

Set `LOG_LEVEL` to `debug`, `info`, `warn`, or `error` to control verbosity.

Logs include request IDs, run IDs, chat IDs, repository IDs, tool names, timing, exit codes, token usage, and cost.

Logs do not include prompts, complete commands, file contents, command output, API keys, cookies, or database URLs.

Redaction also covers authorization headers, OAuth access and refresh tokens, GitHub installation and personal access tokens, private keys, client secrets, and credentials embedded in URLs.

Passwords, verification tokens, reset tokens, the Resend API key, and complete verification and reset URLs are redacted as well. Better Auth's own messages are routed through the same logger with email addresses masked.

## Production

Build and start the single Node.js service.

```sh
pnpm build
NODE_ENV=production pnpm start
```

Install Docker on the host.

Keep `WORKSPACE_ROOT` on a persistent disk.

Run one active agent at a time with `MAX_ACTIVE_RUNS=1` for the cheapest V0 deployment.

## Checkpoint design

A chat has no local branch. Creating one writes a database row and nothing else.

The host keeps one protected bare mirror under `repos/<repository-id>.git`.

The first time the agent needs the repository, the mirror is updated, the base branch is resolved to an exact commit, and the chat gets a separate local clone under `chats/<chat-id>/repository` checked out at that commit with a detached HEAD.

`switch_base_branch` re-creates that checkout at another branch, and only while the chat has no changes. Existing work is never rebased, transferred, or discarded.

At the end of a run, the worker stages every non-ignored change.

It creates an internal commit without running repository Git hooks.

It stores the commit SHA and base SHA in Neon.

It pushes the resulting commit into `refs/cloud-agents/chats/<chat-id>` in the mirror, which is the durable record of the chat's work. HEAD stays detached at the checkpoint.

Neon stores only the base commit, checkpoint commit, and internal ref.

A chat that was evicted is restored by checking that checkpoint out again, still detached.

The UI requests a Git diff only when it needs to display code changes.

File contents, search results, command output, and process logs are never stored in Neon. Tool rows persist bounded summaries and metadata only: paths, line counts, byte counts, match counts, exit codes, and durations, with credentials redacted from command previews.

Process logs stay inside the container and are streamed to the browser as transient events.

Containers are disposable.

Chat checkouts can be restored from the protected repository mirror.

A complete host-disk loss is outside V0 recovery.

Object storage can back up Git bundles in a later version.

## Security boundaries

Cloud Agents accepts HTTPS GitHub repository URLs. Public repositories need no installation; private ones require the GitHub App.

Repository URLs containing embedded credentials are rejected.

Sandbox containers never receive session tokens, provider tokens, installation tokens, client secrets, the GitHub App private key, or the webhook secret.

Sandbox containers run as a non-root user, with all Linux capabilities dropped, `no-new-privileges`, no Docker socket, no additional host mounts, and CPU, memory, PID, disk, and execution-time limits. Disk quotas apply only on Docker storage drivers that support them.

Containers have outbound internet through the default bridge network. Host networking is never used. Commands, package installs, Git operations, and internet access never ask the user for permission; the limits above are invisible platform boundaries, not chat permissions.

Docker with a bind mount is a useful V0 boundary, but it is not a hostile multi-tenant security boundary.

Use gVisor or microVM isolation before allowing untrusted public users.

### Browser sidecar

The browser sidecar runs as a non-root user with all Linux capabilities dropped, `no-new-privileges`, a read-only root filesystem, tmpfs for `/tmp` and the home directory, a private IPC namespace, and its own memory, CPU, and PID limits.

It has no repository mount, no host mount, no Docker socket, no database credentials, no OpenRouter key, no GitHub credentials, and no user tokens.

The Chromium sandbox stays enabled. `docker/browser/seccomp.json` is Docker's default seccomp profile plus the `clone`, `unshare`, and `chroot` syscalls Chromium's user-namespace sandbox needs, so no capability has to be added back. Without that profile Chromium cannot create a user namespace and the sandbox would have to be turned off.

Each browser-enabled chat gets its own private Docker network. Docker's inter-network isolation keeps a chat's browser away from every other chat's container. The browser reaches the chat's application through the `workspace` alias, so the application must listen on `0.0.0.0`.

Navigation to `localhost` or `127.0.0.1` is rewritten to that alias. The chat keeps the original URL.

Cloud metadata endpoints, the host gateway, loopback, and private address ranges are refused before navigation and again inside the sidecar, where the hostname is resolved and every returned address is checked. That second check is what makes a public hostname pointing at a private address fail. The browser still reaches the public internet.

The Playwright protocol is never exposed. The sidecar runs a small controller with a fixed set of actions, so the backend sends intents rather than browser automation code. There is no tool for evaluating arbitrary JavaScript. The controller port is published only on the loopback interface and every request carries a random per-sidecar token that never reaches the agent, the frontend, the logs, or the database.

Page HTML, accessibility snapshots, cookies, storage, console text, and typed values are never persisted. Typed text is recorded as `[REDACTED]` with a character count whenever it is marked sensitive, typed into a password field, typed into a field whose name reads as a secret, or shaped like a token.

Screenshots are written to `WORKSPACE_ROOT/artifacts/<chatId>` outside the repository checkout, so they never enter Git. Postgres stores only metadata. They are served through an authenticated, chat-scoped route.
