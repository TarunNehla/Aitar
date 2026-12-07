import "./landing.css";
import { brandName } from "../auth/auth-copy";
import { Icon, type IconName } from "../components/Icon";
import { ProviderIcon } from "../components/ProviderIcon";
import { modelCatalog } from "../../shared/models";

interface LandingPageProps {
  onGetStarted: () => void;
}

const repositoryUrl = "https://github.com/TarunNehla/Aitar";

const workflow = [
  {
    number: "01",
    title: "Connect a repository",
    description: "Choose a GitHub repository and Aitar prepares a private cloud workspace.",
  },
  {
    number: "02",
    title: "Describe the change",
    description: "Ask for a feature, a fix, or an investigation in plain English.",
  },
  {
    number: "03",
    title: "Review the result",
    description: "Follow the work, inspect the code, and open a pull request when it is ready.",
  },
];

const previewSteps: { icon: IconName; verb: string; code?: string; detail?: string }[] = [
  { icon: "search", verb: "Searched", code: "src/routes" },
  { icon: "file-diff", verb: "Edited", code: "settings/account.tsx" },
  { icon: "terminal", verb: "Ran", code: "pnpm test", detail: "42 passed" },
  { icon: "mouse-pointer-click", verb: "Clicked", detail: "Save changes" },
  { icon: "camera", verb: "Took a screenshot" },
];

const branches = ["agent/account-settings-3f9a17c4", "agent/fix-checkout-total-7b1d24e8", "agent/upgrade-vite-c05f96b2"];

export function LandingPage({ onGetStarted }: LandingPageProps) {
  return (
    <div className="landing-page">
      <header className="landing-header">
        <a className="landing-brand" href="#top" aria-label={`${brandName} home`}>
          <img src="/logo.png" alt="" />
          <span>{brandName}</span>
        </a>

        <nav className="landing-nav" aria-label="Sections">
          <a href="#how-it-works">How it works</a>
          <a href="#features">Features</a>
        </nav>

        <div className="landing-header-actions">
          <a className="landing-github-link" href={repositoryUrl} target="_blank" rel="noopener noreferrer">
            <ProviderIcon provider="github" size={16} />
            <span>GitHub</span>
          </a>
          <button className="landing-button secondary" onClick={onGetStarted}>
            Sign in
          </button>
        </div>
      </header>

      <main id="top">
        <section className="landing-hero" aria-labelledby="landing-title">
          <div className="landing-hero-copy">
            <a className="landing-announcement" href={repositoryUrl} target="_blank" rel="noopener noreferrer">
              <span className="landing-live-dot" aria-hidden="true" />
              Open source cloud coding agent
              <Icon name="arrow-right" size={14} />
            </a>

            <h1 id="landing-title">
              Describe the change.{" "}
              <span className="landing-title-line">
                Get back a{" "}
                <span className="landing-inline-chip">
                  <Icon name="git-pull-request" size={20} />
                  pull request
                </span>
              </span>
            </h1>

            <p className="landing-intro">
              A coding agent that works in the cloud. Aitar opens your repository in a private
              workspace, writes the code, runs the tests, and prepares the change for review.
            </p>

            <div className="landing-hero-actions">
              <button className="landing-button primary" onClick={onGetStarted}>
                Get started
                <Icon name="arrow-right" size={16} />
              </button>
              <a className="landing-button secondary" href="#how-it-works">
                See how it works
              </a>
            </div>

            <ul className="landing-facts" aria-label="Highlights">
              <li>Isolated containers</li>
              <li>One branch per chat</li>
              <li>Real browser tests</li>
            </ul>
          </div>

          <div className="landing-preview" aria-label="Example session">
            <div className="landing-preview-bar">
              <span className="landing-preview-repo">
                <Icon name="folder-git-2" size={14} />
                acme/storefront
              </span>
              <span className="landing-mono-chip">agent/account-settings-3f9a17c4</span>
            </div>

            <div className="landing-preview-thread">
              <p className="landing-preview-request">
                Add an account settings page, test the form, and open a pull request
              </p>

              <ol className="landing-preview-steps">
                {previewSteps.map((step) => (
                  <li key={step.verb}>
                    <Icon name={step.icon} size={14} />
                    <span className="landing-step-verb">{step.verb}</span>
                    {step.code && <code>{step.code}</code>}
                    {step.detail && <span className="landing-step-detail">{step.detail}</span>}
                  </li>
                ))}
              </ol>

              <div className="landing-pr-card">
                <div className="landing-pr-head">
                  <span className="landing-pr-state">
                    <Icon name="git-pull-request" size={14} />
                    Open
                  </span>
                  <span className="landing-pr-number">#482</span>
                  <span className="landing-diff-totals">
                    <b>+128</b>
                    <i>−14</i>
                  </span>
                </div>
                <strong>Add account settings page</strong>
              </div>
            </div>
          </div>
        </section>

        <section id="how-it-works" className="landing-section" aria-labelledby="workflow-title">
          <div className="landing-section-heading">
            <p className="landing-eyebrow">How it works</p>
            <h2 id="workflow-title">From request to pull request</h2>
          </div>

          <ol className="landing-workflow">
            {workflow.map((step) => (
              <li className="landing-workflow-step" key={step.number}>
                <span className="landing-step-number">{step.number}</span>
                <h3>{step.title}</h3>
                <p>{step.description}</p>
              </li>
            ))}
          </ol>
        </section>

        <section id="features" className="landing-section" aria-labelledby="features-title">
          <div className="landing-section-heading">
            <p className="landing-eyebrow">Built for real work</p>
            <h2 id="features-title">Your repository stays off your computer</h2>
          </div>

          <div className="landing-bento">
            <article className="landing-card wide">
              <FeatureHeading icon="terminal" title="A private workspace per task">
                Each chat runs commands in an isolated container with your repository cloned in.
              </FeatureHeading>
              <pre className="landing-terminal" aria-label="Example commands">
                <span><i>$</i> git clone acme/storefront</span>
                <span><i>$</i> pnpm install</span>
                <span><i>$</i> pnpm test</span>
                <span className="landing-terminal-result">42 passed in 3.1s</span>
              </pre>
            </article>

            <article className="landing-card">
              <FeatureHeading icon="layers" title="One branch per chat">
                Each chat works in its own checkout and publishes to its own branch.
              </FeatureHeading>
              <ul className="landing-branch-list">
                {branches.map((branch) => (
                  <li key={branch}>
                    <span className="landing-mono-chip">{branch}</span>
                  </li>
                ))}
              </ul>
            </article>

            <article className="landing-card">
              <FeatureHeading icon="mouse-pointer-click" title="Tests changes in a real browser">
                It opens your app, clicks through the change, and keeps the screenshots.
              </FeatureHeading>
              <ul className="landing-mini-steps">
                <li><Icon name="globe" size={14} /><span>Opened</span><code>localhost:3000</code></li>
                <li><Icon name="mouse-pointer-click" size={14} /><span>Clicked</span><em>Save changes</em></li>
                <li><Icon name="camera" size={14} /><span>Took a screenshot</span></li>
              </ul>
            </article>

            <article className="landing-card wide">
              <FeatureHeading icon="file-diff" title="Every change as a readable diff">
                Read each file in the thread, or download the patch and apply it yourself.
              </FeatureHeading>
              <div className="landing-diff" aria-label="Example diff">
                <div className="landing-diff-file">
                  <code>src/settings/account.tsx</code>
                  <span className="landing-diff-totals"><b>+3</b><i>−1</i></span>
                </div>
                <code className="context">  return (</code>
                <code className="deleted">-   &lt;Form onSubmit={"{save}"}&gt;</code>
                <code className="added">+   &lt;Form onSubmit={"{save}"} validate={"{schema}"}&gt;</code>
                <code className="added">+     &lt;EmailField required /&gt;</code>
                <code className="added">+     &lt;SaveButton /&gt;</code>
              </div>
            </article>

            <article className="landing-card">
              <FeatureHeading icon="sparkles" title="Pick the model per chat">
                Switch models any time and choose how long it thinks.
              </FeatureHeading>
              <ul className="landing-chip-cloud">
                {modelCatalog.map((model) => (
                  <li key={model.id}>{model.label}</li>
                ))}
              </ul>
            </article>

            <article className="landing-card">
              <FeatureHeading icon="git-pull-request" title="Ends in a pull request">
                When the work is ready, review it on GitHub like any other change.
              </FeatureHeading>
              <div className="landing-pr-card">
                <div className="landing-pr-head">
                  <span className="landing-pr-state">
                    <Icon name="git-pull-request" size={14} />
                    Open
                  </span>
                  <span className="landing-pr-number">#483</span>
                </div>
                <strong>Fix checkout total rounding</strong>
              </div>
            </article>

            <article className="landing-card">
              <FeatureHeading icon="globe" title="Open source">
                Read the code, run it yourself, or deploy it on your own server.
              </FeatureHeading>
              <a className="landing-repo-link" href={repositoryUrl} target="_blank" rel="noopener noreferrer">
                <ProviderIcon provider="github" size={16} />
                <code>TarunNehla/Aitar</code>
                <Icon name="external-link" size={14} />
              </a>
            </article>
          </div>
        </section>

        <section className="landing-cta" aria-labelledby="cta-title">
          <div>
            <h2 id="cta-title">Start with one repository</h2>
            <p>Connect GitHub and ask Aitar to make your first change.</p>
          </div>
          <button className="landing-button primary" onClick={onGetStarted}>
            Get started
            <Icon name="arrow-right" size={16} />
          </button>
        </section>
      </main>

      <footer className="landing-footer">
        <span className="landing-brand small">
          <img src="/logo.png" alt="" />
          {brandName}
        </span>
        <span>© {new Date().getFullYear()} {brandName}</span>
      </footer>
    </div>
  );
}

function FeatureHeading({ icon, title, children }: { icon: IconName; title: string; children: string }) {
  return (
    <div className="landing-card-heading">
      <span className="landing-card-icon">
        <Icon name={icon} size={16} />
      </span>
      <h3>{title}</h3>
      <p>{children}</p>
    </div>
  );
}
