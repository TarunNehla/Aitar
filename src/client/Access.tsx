import { useState } from "react";
import { ArrowLeft, Mail } from "lucide-react";
import { identity, problem, read, useResource } from "./data";
import { Brand, Continue, Horizon, Notice } from "./ui";
const titles = {
  login: "Welcome to Aitar",
  join: "Create an account",
  forgot: "Reset your password",
  reset: "Choose a password",
  verify: "Verify your email",
};
export function Access() {
  const params = new URLSearchParams(location.search);
  const token = params.get("token");
  const [screen, show] = useState<keyof typeof titles>(
    location.pathname === "/reset-password" ? (token ? "reset" : "forgot") : "login",
  );
  const [email, setEmail] = useState("");
  const [waiting, wait] = useState(false);
  const [error, fail] = useState(
    params.has("error") ? "This link or sign-in attempt failed. Please try again." : "",
  );
  const [note, tell] = useState("");
  const methods = useResource<{ emailPassword: boolean }>("auth-methods");
  function change(page: keyof typeof titles) {
    show(page);
    fail("");
    tell("");
  }
  async function run(action: () => Promise<{ error: { message?: string } | null }>, success?: () => void) {
    wait(true);
    fail("");
    tell("");
    try {
      const { error } = await action();
      if (error) throw new Error(error.message || "Could not sign in. Please retry.");
      success?.();
    } catch (e) {
      fail(problem(e));
    } finally {
      wait(false);
    }
  }
  const simple = screen === "login" || screen === "join";
  return (
    <main className="access">
      <aside className="poster">
        <Horizon />
        <strong>
          From idea
          <br />
          to first draft.
        </strong>
      </aside>
      <section>
        <a href="/" className="return">
          <ArrowLeft /> Back
        </a>
        <div className="authbox">
          <Brand />
          <h1>{titles[screen]}</h1>
          {simple && read("idea") && <p>Your draft is here. Review it after signing in.</p>}
          {simple &&
            (["google", "github"] as const).map((provider) => (
              <button
                className="provider"
                key={provider}
                disabled={waiting}
                onClick={() =>
                  run(() =>
                    identity.signIn.social({ provider, callbackURL: "/", errorCallbackURL: "/login" }),
                  )
                }
              >
                Continue with {provider === "google" ? "Google" : "GitHub"}
              </button>
            ))}
          <Notice text={methods.error} retry={methods.reload} />
          {methods.value?.emailPassword && (
            <>
              {simple && (
                <div className="separator">
                  <Mail /> or use email
                </div>
              )}
              <form
                key={screen}
                onSubmit={(e) => {
                  e.preventDefault();
                  const form = new FormData(e.currentTarget);
                  const password = String(form.get("password") || "");
                  const sent = () => tell("Check your inbox for a link if this address is eligible.");
                  if (screen === "forgot")
                    return void run(
                      () =>
                        identity.requestPasswordReset({
                          email,
                          redirectTo: location.origin + "/reset-password",
                        }),
                      sent,
                    );
                  if (screen === "verify")
                    return void run(() => identity.sendVerificationEmail({ email, callbackURL: "/" }), sent);
                  if (screen === "reset")
                    return void run(
                      () => identity.resetPassword({ token: token!, newPassword: password }),
                      () => location.assign("/login"),
                    );
                  if (screen === "join")
                    return void run(
                      () =>
                        identity.signUp.email({
                          email,
                          password,
                          name: String(form.get("name")),
                          callbackURL: "/",
                        }),
                      sent,
                    );
                  void run(
                    () => identity.signIn.email({ email, password }),
                    () => location.assign("/"),
                  );
                }}
              >
                {screen === "join" && (
                  <label>
                    Name
                    <input name="name" autoComplete="name" required />
                  </label>
                )}
                {screen !== "reset" && (
                  <label>
                    Email
                    <input
                      required
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      autoComplete="email"
                    />
                  </label>
                )}
                {(simple || screen === "reset") && (
                  <label>
                    Password
                    <input
                      required
                      type="password"
                      minLength={8}
                      name="password"
                      autoComplete={screen === "login" ? "current-password" : "new-password"}
                    />
                  </label>
                )}
                <button className="solid" disabled={waiting}>
                  {waiting ? "Please wait…" : <Continue />}
                </button>
              </form>
              {screen === "login" ? (
                <div className="links">
                  <button onClick={() => change("forgot")}>Forgot password?</button>
                  <button onClick={() => change("join")}>Create account</button>
                  <button onClick={() => change("verify")}>Resend verification</button>
                </div>
              ) : (
                <button onClick={() => change("login")}>Back to sign in</button>
              )}
            </>
          )}
          <Notice text={error} />
          {note && <p role="status">{note}</p>}
        </div>
      </section>
    </main>
  );
}
