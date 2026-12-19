# Aitar interface

Use one main action per view. Keep model selection close to the prompt. Repository access belongs in Code. No account should require a repository to start a chat.

## Navigation

The workspace uses hash routes. The home page opens a task, `#/code` connects projects, and `#/c/<id>` opens a conversation. The server also handles direct login, verification and password reset links. Keep drafts scoped to the current tab, user and conversation. A guest draft requires an explicit send after authentication.

## Components

- `Welcome.tsx` owns guest entry and the task form shared with the signed-in home.
- `Access.tsx` and `Account.tsx` handle identity through Better Auth.
- `app/App.tsx` owns routing, the sidebar and session creation.
- `Conversation.tsx` owns one conversation. Switching chats must close its event stream, abort outstanding reads and reset pending state.
- `Repositories.tsx` handles GitHub installations and public repositories.
- `ui.tsx` contains shared visual controls, the brand and the horizon illustration.

Use Lucide icons, native form controls with accessible names, keyboard focus styles and the palette in `styles.css`. Test phone widths, long unbroken text, retry after a failed send and switching between active conversations.
