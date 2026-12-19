import { useState } from "react";
import { identity, problem, useResource } from "./data";
import { Notice } from "./ui";
export function Account({ email }: { email: string }) {
  const [error, fail] = useState("");
  const [note, tell] = useState("");
  const methods = useResource<{ emailPassword: boolean }>("auth-methods");
  async function run(work: () => Promise<{ error: { message?: string } | null }>, done: () => void) {
    try {
      fail("");
      tell("");
      const result = await work();
      if (result.error) throw Error(result.error.message || "Request failed");
      done();
    } catch (e) {
      fail(problem(e));
    }
  }
  return (
    <div className="account">
      <p>{email}</p>
      {(["google", "github"] as const).map((provider) => (
        <button
          className="provider"
          key={provider}
          onClick={() =>
            run(
              () => identity.linkSocial({ provider, callbackURL: "/" }),
              () => {},
            )
          }
        >
          Link {provider === "google" ? "Google" : "GitHub"}
        </button>
      ))}
      {methods.value?.emailPassword && (
        <details>
          <summary>Change password</summary>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const form = e.currentTarget;
              const data = new FormData(form);
              void run(
                () =>
                  identity.changePassword({
                    currentPassword: String(data.get("current")),
                    newPassword: String(data.get("next")),
                    revokeOtherSessions: true,
                  }),
                () => {
                  form.reset();
                  tell("Password changed.");
                },
              );
            }}
          >
            <label>
              Current password
              <input name="current" type="password" required />
            </label>
            <label>
              New password
              <input name="next" minLength={8} type="password" required />
            </label>
            <button className="solid">Save changes</button>
          </form>
        </details>
      )}
      <Notice text={error} />
      {note}
      <button
        className="solid"
        onClick={() =>
          run(
            () => identity.signOut(),
            () => {
              for (const key of Object.keys(sessionStorage))
                if (key.startsWith("studio/")) sessionStorage.removeItem(key);
              location.assign("/");
            },
          )
        }
      >
        Sign out
      </button>
    </div>
  );
}
