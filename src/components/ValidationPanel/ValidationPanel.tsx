import { useId } from 'react';
import type { IssueSeverity, ValidationIssue } from '../../engine';
import { summariseIssues } from '../../engine';
import './ValidationPanel.css';

export interface ValidationPanelProps {
  issues: ValidationIssue[];
  /** Jump to a step in the editor. */
  onSelectStep?: (stepId: string) => void;
  /** Used to label "Go to …" buttons. */
  stepTitle?: (stepId: string) => string;
  heading?: string;
}

const SEVERITY: Record<IssueSeverity, { icon: string; label: string }> = {
  error: { icon: '✕', label: 'Problem' },
  warning: { icon: '!', label: 'Heads-up' },
  info: { icon: 'i', label: 'Note' },
};

/**
 * The workflow's health check: dead ends, unreachable steps, loops, broken
 * routes and shaky conditions. Severity is conveyed by icon *and* text.
 */
export function ValidationPanel({ issues, onSelectStep, stepTitle, heading = 'Health check' }: ValidationPanelProps) {
  const headingId = useId();
  const counts = summariseIssues(issues);
  const healthy = counts.error === 0 && counts.warning === 0;

  return (
    <section className="validation-panel" aria-labelledby={headingId}>
      <div className="validation-panel__header">
        <h2 id={headingId} className="validation-panel__heading">
          {heading}
        </h2>
        <p className="validation-panel__counts" aria-live="polite">
          {counts.error} {counts.error === 1 ? 'problem' : 'problems'}, {counts.warning} {counts.warning === 1 ? 'heads-up' : 'heads-ups'}
        </p>
      </div>

      {healthy && (
        <p className="validation-panel__healthy">
          <span aria-hidden="true">🌱 </span>No dead ends, loops or lost steps. Nicely pruned!
        </p>
      )}

      {issues.length > 0 && (
        <ul className="validation-panel__list">
          {issues.map((issue) => {
            const { icon, label } = SEVERITY[issue.severity];
            const target = issue.stepIds[0];
            return (
              <li key={issue.key} className={`validation-panel__item validation-panel__item--${issue.severity}`}>
                <span className="validation-panel__icon" aria-hidden="true">
                  {icon}
                </span>
                <div className="validation-panel__body">
                  <p>
                    <strong className="validation-panel__label">{label}:</strong> {issue.message}
                  </p>
                  {onSelectStep && target && (
                    <button type="button" className="btn btn--small validation-panel__go" onClick={() => onSelectStep(target)}>
                      Go to {stepTitle ? `“${stepTitle(target)}”` : 'step'}
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
