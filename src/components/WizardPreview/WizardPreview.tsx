import { useEffect, useId, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import type { AnswerValue, Answers, Field, Workflow } from '../../engine';
import { answersForPath, findStep, isEmptyAnswer, nextFor, validateStepAnswers } from '../../engine';
import './WizardPreview.css';

export interface WizardPreviewProps {
  workflow: Workflow;
  /** Lets the builder highlight the step being previewed. */
  onActiveStepChange?: (stepId: string | null) => void;
  /** Optional heading override. */
  heading?: string;
}

type Status = { kind: 'filling' } | { kind: 'done'; outcome?: string } | { kind: 'stuck'; message: string };

function formatAnswer(field: Field, value: AnswerValue | undefined): string {
  if (isEmptyAnswer(value)) return '(blank)';
  if (field.type === 'yesno') return value ? 'Yes' : 'No';
  if (field.type === 'select') return field.options?.find((o) => o.value === value)?.label ?? String(value);
  return String(value);
}

function FieldInput({
  field,
  value,
  error,
  onChange,
}: {
  field: Field;
  value: AnswerValue | undefined;
  error?: string;
  onChange: (value: AnswerValue) => void;
}) {
  const id = useId();
  const helpId = field.helpText ? `${id}-help` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [helpId, errorId].filter(Boolean).join(' ') || undefined;
  const requiredMark = field.required ? (
    <span className="wizard-preview__required" aria-hidden="true">
      {' '}*
    </span>
  ) : null;
  const common = {
    'aria-describedby': describedBy,
    'aria-invalid': error ? true : undefined,
    'aria-required': field.required ? true : undefined,
  } as const;

  const help = field.helpText && (
    <p id={helpId} className="hint">
      {field.helpText}
    </p>
  );
  const errorNode = error && (
    <p id={errorId} className="error-text">
      {error}
    </p>
  );

  if (field.type === 'yesno') {
    return (
      <fieldset className="wizard-preview__field wizard-preview__yesno" {...common}>
        <legend className="label">
          {field.label}
          {requiredMark}
        </legend>
        {help}
        <div className="row">
          {[true, false].map((option) => (
            <label key={String(option)} className="wizard-preview__choice">
              <input type="radio" name={id} checked={value === option} onChange={() => onChange(option)} />
              {option ? 'Yes' : 'No'}
            </label>
          ))}
        </div>
        {errorNode}
      </fieldset>
    );
  }

  return (
    <div className="wizard-preview__field">
      <label className="label" htmlFor={id}>
        {field.label}
        {requiredMark}
      </label>
      {help}
      {field.type === 'select' ? (
        <select id={id} className="select" value={typeof value === 'string' ? value : ''} onChange={(e) => onChange(e.target.value || null)} {...common}>
          <option value="">Choose one…</option>
          {(field.options ?? []).map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      ) : (
        <input
          id={id}
          className="input"
          type={field.type === 'number' ? 'number' : field.type === 'date' ? 'date' : 'text'}
          inputMode={field.type === 'number' ? 'decimal' : undefined}
          min={field.type === 'number' ? field.min : undefined}
          max={field.type === 'number' ? field.max : undefined}
          value={value === null || value === undefined || typeof value === 'boolean' ? '' : String(value)}
          onChange={(e) => {
            const raw = e.target.value;
            if (field.type === 'number') onChange(raw === '' ? null : Number(raw));
            else onChange(raw === '' ? null : raw);
          }}
          {...common}
        />
      )}
      {errorNode}
    </div>
  );
}

/**
 * Fill the workflow as an end user would. Branching is live: change a rule in
 * the builder and the next "Continue" follows the new logic.
 */
export function WizardPreview({ workflow, onActiveStepChange, heading = 'Live preview' }: WizardPreviewProps) {
  const headingId = useId();
  const [history, setHistory] = useState<string[]>([workflow.startStepId]);
  const [answers, setAnswers] = useState<Answers>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<Status>({ kind: 'filling' });
  const stepHeadingRef = useRef<HTMLHeadingElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const focusOnStepChange = useRef(false);

  const currentId = history[history.length - 1];
  const step = currentId ? findStep(workflow, currentId) : undefined;

  const restart = () => {
    setHistory([workflow.startStepId]);
    setAnswers({});
    setErrors({});
    setStatus({ kind: 'filling' });
  };

  // Start over when the workflow is swapped or the current step disappears.
  useEffect(() => {
    restart();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workflow.id, workflow.startStepId]);
  useEffect(() => {
    if (status.kind === 'filling' && currentId && !step) restart();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentId, step, status.kind]);

  useEffect(() => {
    onActiveStepChange?.(status.kind === 'filling' && step ? step.id : null);
  }, [onActiveStepChange, status.kind, step]);

  useEffect(() => {
    if (focusOnStepChange.current) {
      stepHeadingRef.current?.focus();
      focusOnStepChange.current = false;
    }
  }, [history, status]);

  const setAnswer = (fieldId: string, value: AnswerValue) => {
    setAnswers((prev) => ({ ...prev, [fieldId]: value }));
    if (errors[fieldId]) {
      setErrors((prev) => {
        const rest = { ...prev };
        delete rest[fieldId];
        return rest;
      });
    }
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!step) return;
    const stepErrors = validateStepAnswers(step, answers);
    setErrors(stepErrors);
    if (Object.keys(stepErrors).length > 0) {
      requestAnimationFrame(() => {
        const invalid = formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
        const target = invalid?.tagName === 'FIELDSET' ? invalid.querySelector<HTMLElement>('input') : invalid;
        target?.focus();
      });
      return;
    }
    const next = nextFor(workflow, step, answersForPath(workflow, history, answers));
    focusOnStepChange.current = true;
    if (next.kind === 'step') {
      if (history.includes(next.stepId)) {
        setStatus({ kind: 'stuck', message: 'This path loops back to a step you’ve already visited. Check the health panel for the loop.' });
      } else {
        setHistory([...history, next.stepId]);
      }
    } else if (next.kind === 'end') {
      setStatus({ kind: 'done', outcome: next.outcome });
    } else {
      setStatus({
        kind: 'stuck',
        message:
          next.reason === 'missing-step'
            ? 'This route points to a step that doesn’t exist anymore.'
            : 'None of this step’s branches matched and there’s no default route. That’s a dead end!',
      });
    }
  };

  const back = () => {
    focusOnStepChange.current = true;
    if (status.kind !== 'filling') {
      setStatus({ kind: 'filling' });
      return;
    }
    setErrors({});
    setHistory(history.slice(0, -1));
  };

  const pathTitles = history.map((id) => findStep(workflow, id)?.title || 'Untitled step');

  return (
    <section className="wizard-preview" aria-labelledby={headingId}>
      <header className="wizard-preview__header">
        <h2 id={headingId} className="wizard-preview__heading">
          {heading}
        </h2>
        <button type="button" className="btn btn--small" onClick={restart}>
          Start over
        </button>
      </header>

      {!findStep(workflow, workflow.startStepId) ? (
        <p className="hint">Add a first step to start previewing.</p>
      ) : (
        <>
          <nav aria-label="Path so far">
            <ol className="wizard-preview__path">
              {pathTitles.map((title, i) => (
                <li key={`${history[i]}-${i}`} aria-current={i === pathTitles.length - 1 && status.kind === 'filling' ? 'step' : undefined}>
                  {title}
                </li>
              ))}
            </ol>
          </nav>

          <div className="wizard-preview__card">
            {status.kind === 'done' && (
              <div className="wizard-preview__done" role="status">
                <h3 ref={stepHeadingRef} tabIndex={-1} className="wizard-preview__step-title">
                  <span aria-hidden="true">🎉 </span>
                  {status.outcome || 'All done!'}
                </h3>
                <dl className="wizard-preview__summary">
                  {history.flatMap((id) =>
                    (findStep(workflow, id)?.fields ?? []).map((f) => (
                      <div key={f.id}>
                        <dt>{f.label}</dt>
                        <dd>{formatAnswer(f, answers[f.id])}</dd>
                      </div>
                    )),
                  )}
                </dl>
                <div className="row">
                  <button type="button" className="btn" onClick={back}>
                    ← Back
                  </button>
                  <button type="button" className="btn btn--primary" onClick={restart}>
                    Try another path
                  </button>
                </div>
              </div>
            )}

            {status.kind === 'stuck' && (
              <div className="wizard-preview__stuck" role="alert">
                <h3 ref={stepHeadingRef} tabIndex={-1} className="wizard-preview__step-title">
                  Uh-oh, stuck in the woods
                </h3>
                <p>{status.message}</p>
                <button type="button" className="btn" onClick={back}>
                  ← Back
                </button>
              </div>
            )}

            {status.kind === 'filling' && step && (
              <form ref={formRef} onSubmit={onSubmit} noValidate className="stack">
                <div>
                  <p className="wizard-preview__counter">Step {history.length}</p>
                  <h3 ref={stepHeadingRef} tabIndex={-1} className="wizard-preview__step-title">
                    {step.title || 'Untitled step'}
                  </h3>
                  {step.description && <p className="hint">{step.description}</p>}
                </div>
                {step.fields.length === 0 && <p className="hint">Nothing to answer here. Continue when ready.</p>}
                {step.fields.map((field) => (
                  <FieldInput
                    key={field.id}
                    field={field}
                    value={answers[field.id]}
                    error={errors[field.id]}
                    onChange={(v) => setAnswer(field.id, v)}
                  />
                ))}
                {Object.keys(errors).length > 0 && (
                  <p className="error-text" role="alert">
                    A few answers need attention before you continue.
                  </p>
                )}
                <div className="row">
                  <button type="button" className="btn" onClick={back} disabled={history.length <= 1}>
                    ← Back
                  </button>
                  <span className="spacer" />
                  <button type="submit" className="btn btn--primary">
                    Continue →
                  </button>
                </div>
              </form>
            )}
          </div>
        </>
      )}
    </section>
  );
}
