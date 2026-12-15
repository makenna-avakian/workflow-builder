import { useId } from 'react';

export interface WelcomePanelProps {
  onStartDemo: () => void;
  onExploreBuilder: () => void;
  onDismiss: () => void;
}

const STEPS = [
  {
    title: 'Draft',
    text: 'Pick a sample (fictional) ordinance. An AI draft streams in: steps, questions and branches.',
  },
  {
    title: 'Review',
    text: 'Accept, edit or reject every item. Each shows its confidence and the clause it came from.',
  },
  {
    title: 'Build',
    text: 'Send what you approved to the builder. The health check catches dead ends, loops and lost steps.',
  },
  {
    title: 'Fill it out',
    text: 'Try it as a business owner in the live preview and watch the branches skip what doesn’t apply.',
  },
] as const;

/**
 * First-run orientation: what this is, who it's for, and the one path to try.
 * Dismissal is remembered in this browser; "How it works" in the header brings it back.
 */
export function WelcomePanel({ onStartDemo, onExploreBuilder, onDismiss }: WelcomePanelProps) {
  const headingId = useId();
  return (
    <section className="welcome card" aria-labelledby={headingId}>
      <div className="welcome__intro">
        <h2 id={headingId} className="welcome__heading">
          Turn a long, fuzzy regulation into a form people can actually finish
        </h2>
        <p>
          Branchling is a prototype for <strong>compliance teams</strong> who turn rules into step-by-step forms. AI drafts a branching
          workflow, every question traces back to the clause that requires it, and <strong>a person approves each item</strong> before it
          goes anywhere.
        </p>
        <p className="hint">Everything here is fictional and runs in your browser. Demo mode uses pre-written AI drafts; no data leaves the page.</p>
      </div>

      <ol className="welcome__steps" aria-label="The guided demo">
        {STEPS.map((step, index) => (
          <li key={step.title} className="welcome__step">
            <span className="welcome__step-number" aria-hidden="true">
              {index + 1}
            </span>
            <span>
              <strong>{step.title}.</strong> {step.text}
            </span>
          </li>
        ))}
      </ol>

      <div className="row welcome__actions">
        <button type="button" className="btn btn--primary" onClick={onStartDemo}>
          Start the guided demo →
        </button>
        <button type="button" className="btn btn--ghost" onClick={onExploreBuilder}>
          Skip to the builder example
        </button>
        <span className="spacer" />
        <button type="button" className="btn btn--ghost btn--small" onClick={onDismiss}>
          Hide this intro
        </button>
      </div>
    </section>
  );
}
