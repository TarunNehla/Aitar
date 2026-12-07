import { useId, useState, type ReactNode } from "react";
import { api } from "../../lib/api";
import { describeSetupError } from "../repository";
import { Dialog } from "../../components/Dialog";
import {
  GitHubRepositoryPicker,
  type GitHubInstallation,
  type GitHubRepository,
} from "./GitHubRepositoryPicker";
import { Icon } from "../../components/Icon";
import { ProviderIcon } from "../../components/ProviderIcon";
import { RepositorySetup } from "./RepositorySetup";
import { Spinner } from "../../components/Spinner";

const sources = ["github", "public"] as const;
type Source = (typeof sources)[number];

export const onboardingQuestion = "What would you like to work on?";

const sourceLabels: Record<Source, string> = {
  github: "Connect GitHub repository",
  public: "Open public repository URL",
};

const sourceDetails: Record<Source, string> = {
  github: "Pick a repository the Aitar app can access",
  public: "Paste the URL of any public Git repository",
};

export function RepositoryConnect({
  variant,
  defaultModel,
  error,
  installationNotice,
  onCreated,
  onClose,
}: {
  variant: "page" | "dialog";
  defaultModel?: string;
  error?: string | null;
  installationNotice?: string | null;
  onCreated: (sessionId: string) => Promise<void>;
  onClose?: () => void;
}) {
  const [source, setSource] = useState<Source | null>(null);
  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState<string | null>(null);
  const [connectError, setConnectError] = useState<string | null>(null);
  const choiceId = useId();

  async function connectGithubRepository(input: {
    installation: GitHubInstallation;
    repository: GitHubRepository;
  }) {
    if (busy) return;
    setBusy(true);
    setConnectError(null);
    setStage("Preparing the repository…");
    try {
      const created = await api<{ repository: { id: string } }>("/api/repositories", {
        method: "POST",
        body: JSON.stringify({
          installationId: input.installation.installationId,
          githubRepositoryId: input.repository.githubRepositoryId,
          name: input.repository.name,
        }),
      });

      setStage("Preparing the workspace…");
      const session = await api<{ session: { id: string } }>(
        `/api/repositories/${created.repository.id}/chats`,
        {
          method: "POST",
          body: JSON.stringify({
            title: "New session",
            ...(defaultModel ? { model: defaultModel } : {}),
          }),
        },
      );

      setStage("Opening the chat…");
      await onCreated(session.session.id);
    } catch (reason) {
      setConnectError(describeSetupError(reason));
    } finally {
      setBusy(false);
      setStage(null);
    }
  }

  const choices: ReactNode = (
    <div className="source-choices">
      {sources.map((entry) => (
        <button
          className="source-choice"
          key={entry}
          type="button"
          aria-labelledby={`${choiceId}-${entry}-label`}
          aria-describedby={`${choiceId}-${entry}-detail`}
          onClick={() => setSource(entry)}
        >
          <span className="source-choice-mark">
            {entry === "github" ? <ProviderIcon provider="github" size={20} /> : <Icon name="globe" size={20} />}
          </span>
          <span className="source-choice-text">
            <span className="source-choice-label" id={`${choiceId}-${entry}-label`}>{sourceLabels[entry]}</span>
            <span className="source-choice-detail" id={`${choiceId}-${entry}-detail`}>{sourceDetails[entry]}</span>
          </span>
          <Icon name="arrow-right" size={16} />
        </button>
      ))}
      {error && <div className="form-error">{error}</div>}
    </div>
  );

  const step: ReactNode = source === "github" ? (
    <>
      <GitHubRepositoryPicker notice={installationNotice} busy={busy} onSelect={connectGithubRepository} />
      {stage && (
        <p className="setup-step active">
          <Spinner size={14} />
          {stage}
        </p>
      )}
      {(connectError ?? error) && <div className="form-error">{connectError ?? error}</div>}
    </>
  ) : (
    <RepositorySetup defaultModel={defaultModel} error={error} onCreated={onCreated} />
  );

  const body = source === null ? choices : step;
  const goBack = busy ? undefined : () => setSource(null);

  if (variant === "dialog") {
    return (
      <Dialog
        title={source === null ? onboardingQuestion : sourceLabels[source]}
        onBack={source === null ? undefined : goBack}
        onClose={busy ? undefined : onClose}
      >
        <div className="repository-connect">{body}</div>
      </Dialog>
    );
  }

  return (
    <main className="onboarding">
      <section className="onboarding-panel">
        <header className="onboarding-header">
          {source !== null && (
            <button className="icon-button" type="button" aria-label="Back" onClick={goBack}>
              <Icon name="arrow-left" size={16} />
            </button>
          )}
          <div className="onboarding-heading">
            <h1>{source === null ? onboardingQuestion : sourceLabels[source]}</h1>
            {source === null && <p>Aitar opens the repository in a private cloud workspace</p>}
          </div>
        </header>
        <div className="repository-connect">{body}</div>
      </section>
    </main>
  );
}
