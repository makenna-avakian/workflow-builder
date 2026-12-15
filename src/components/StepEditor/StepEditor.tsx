import { useId } from 'react';
import type { BranchRule, Field, SourceDocument, Step, StepTarget, Workflow } from '../../engine';
import { createId, describeGroup, describeTarget } from '../../engine';
import { ConditionBuilder } from '../ConditionBuilder/ConditionBuilder';
import type { FieldChoice } from '../ConditionBuilder/ConditionBuilder';
import { FieldEditor } from '../FieldEditor/FieldEditor';
import './StepEditor.css';

export interface StepEditorProps {
  step: Step;
  /** The whole workflow, for route targets and fields that rules can check. */
  workflow: Workflow;
  onChange: (step: Step) => void;
  onDelete?: () => void;
  /** When present, drafted items show which clause they came from. */
  sourceDocument?: SourceDocument;
}

const END_VALUE = '__end__';
const NONE_VALUE = '__none__';

function move<T>(list: T[], index: number, delta: number): T[] {
  const target = index + delta;
  if (target < 0 || target >= list.length) return list;
  const copy = [...list];
  const [item] = copy.splice(index, 1);
  copy.splice(target, 0, item);
  return copy;
}

function TargetPicker({
  label,
  target,
  onChange,
  workflow,
  allowNone,
}: {
  label: string;
  target: StepTarget | null;
  onChange: (target: StepTarget | null) => void;
  workflow: Workflow;
  allowNone?: boolean;
}) {
  const id = useId();
  const value = target === null ? NONE_VALUE : target.kind === 'end' ? END_VALUE : target.stepId;
  const missing = target?.kind === 'step' && !workflow.steps.some((s) => s.id === target.stepId);

  return (
    <div className="target-picker">
      <label className="label" htmlFor={`${id}-target`}>
        {label}
      </label>
      <select
        id={`${id}-target`}
        className="select"
        value={value}
        aria-invalid={missing}
        onChange={(e) => {
          const v = e.target.value;
          if (v === NONE_VALUE) onChange(null);
          else if (v === END_VALUE) onChange({ kind: 'end', outcome: target?.kind === 'end' ? target.outcome : undefined });
          else onChange({ kind: 'step', stepId: v });
        }}
      >
        {missing && <option value={value}>(missing step)</option>}
        {workflow.steps.map((s, i) => (
          <option key={s.id} value={s.id}>
            {i + 1}. {s.title || 'Untitled step'}
          </option>
        ))}
        <option value={END_VALUE}>Finish the workflow</option>
        {allowNone && <option value={NONE_VALUE}>Nowhere (people get stuck)</option>}
      </select>
      {target?.kind === 'end' && (
        <div className="target-picker__outcome">
          <label className="label" htmlFor={`${id}-outcome`}>
            Finish message <span className="hint">(optional)</span>
          </label>
          <input
            id={`${id}-outcome`}
            className="input"
            value={target.outcome ?? ''}
            placeholder="e.g. All set! We’ll be in touch."
            onChange={(e) => onChange({ kind: 'end', outcome: e.target.value || undefined })}
          />
        </div>
      )}
    </div>
  );
}

/** Edits one step: its questions, its branch rules and where it goes by default. */
export function StepEditor({ step, workflow, onChange, onDelete, sourceDocument }: StepEditorProps) {
  const id = useId();
  const update = (patch: Partial<Step>) => onChange({ ...step, ...patch });
  const clauseLabel = (clauseId: string) => sourceDocument?.clauses.find((c) => c.id === clauseId)?.label ?? clauseId;
  const sourceLabel = (ids?: string[]) => (ids && ids.length > 0 ? ids.map(clauseLabel).join(', ') : undefined);

  // Every field in the workflow can be checked; the health check warns about later ones.
  const fieldChoices: FieldChoice[] = workflow.steps.flatMap((s) =>
    (s.id === step.id ? step : s).fields.map((field) => ({ field, stepTitle: s.id === step.id ? `${s.title || 'This step'} (this step)` : s.title || 'Untitled step' })),
  );

  const fieldIndex = new Map(fieldChoices.map((c) => [c.field.id, { field: c.field }] as const));
  const titleOf = (stepId: string) => `“${workflow.steps.find((s) => s.id === stepId)?.title || 'Untitled step'}”`;
  /** One plain-English sentence per branch, so admins can sanity-check the logic without decoding dropdowns. */
  const ruleSentence = (rule: BranchRule) => {
    const goTo =
      rule.goTo.kind === 'end'
        ? `finish the workflow${rule.goTo.outcome ? ` (“${rule.goTo.outcome}”)` : ''}`
        : `go to ${describeTarget(rule.goTo, titleOf)}`;
    return rule.when.conditions.length === 0
      ? `Always ${goTo} (no conditions yet).`
      : `If ${describeGroup(rule.when, fieldIndex)}, ${goTo}.`;
  };

  const updateField = (index: number, field: Field) => update({ fields: step.fields.map((f, i) => (i === index ? field : f)) });
  const addField = () =>
    update({ fields: [...step.fields, { id: createId('field'), label: 'New question', type: 'text' }] });

  const updateRule = (index: number, rule: BranchRule) => update({ rules: step.rules.map((r, i) => (i === index ? rule : r)) });
  const addRule = () => {
    const nextStep = workflow.steps[workflow.steps.findIndex((s) => s.id === step.id) + 1];
    update({
      rules: [
        ...step.rules,
        {
          id: createId('rule'),
          label: '',
          when: { match: 'all', conditions: [] },
          goTo: nextStep ? { kind: 'step', stepId: nextStep.id } : { kind: 'end' },
        },
      ],
    });
  };

  const sourceClauses = step.source && sourceDocument ? sourceDocument.clauses.filter((c) => step.source?.clauseIds.includes(c.id)) : [];

  return (
    <section className="step-editor" aria-labelledby={`${id}-heading`}>
      <header className="step-editor__header">
        <h2 id={`${id}-heading`} className="step-editor__heading">
          Editing: {step.title || 'Untitled step'}
        </h2>
        {step.source?.review && <span className="chip chip--accent">AI draft · {step.source.review} by you</span>}
        {onDelete && (
          <button type="button" className="btn btn--danger btn--small" onClick={onDelete}>
            Delete step
          </button>
        )}
      </header>

      <div className="stack">
        <div>
          <label className="label" htmlFor={`${id}-title`}>
            Step title
          </label>
          <input id={`${id}-title`} className="input" value={step.title} onChange={(e) => update({ title: e.target.value })} />
        </div>
        <div>
          <label className="label" htmlFor={`${id}-desc`}>
            Intro text <span className="hint">(optional)</span>
          </label>
          <textarea
            id={`${id}-desc`}
            className="textarea"
            rows={2}
            value={step.description ?? ''}
            onChange={(e) => update({ description: e.target.value || undefined })}
          />
        </div>

        {sourceClauses.length > 0 && (
          <details className="step-editor__source">
            <summary>Where this came from ({sourceClauses.map((c) => c.label).join(', ')})</summary>
            {sourceClauses.map((c) => (
              <blockquote key={c.id}>
                <cite>{c.label}</cite>
                <p>{c.text}</p>
              </blockquote>
            ))}
          </details>
        )}
      </div>

      <h3 className="section-title step-editor__section">Questions</h3>
      <div className="stack">
        {step.fields.length === 0 && <p className="hint">No questions yet. A step can be purely informational, but most ask something.</p>}
        {step.fields.map((field, index) => (
          <FieldEditor
            key={field.id}
            field={field}
            sourceLabel={sourceLabel(field.source?.clauseIds)}
            onChange={(f) => updateField(index, f)}
            onRemove={() => update({ fields: step.fields.filter((_, i) => i !== index) })}
            onMoveUp={index > 0 ? () => update({ fields: move(step.fields, index, -1) }) : undefined}
            onMoveDown={index < step.fields.length - 1 ? () => update({ fields: move(step.fields, index, 1) }) : undefined}
          />
        ))}
        <div>
          <button type="button" className="btn" onClick={addField}>
            + Add a question
          </button>
        </div>
      </div>

      <h3 className="section-title step-editor__section">Where to next?</h3>
      <p className="hint">
        Branches send people to different steps based on their answers. They’re checked top to bottom and the first match wins. If
        none match, people take the “otherwise” route.
      </p>
      <ol className="step-editor__rules">
        {step.rules.map((rule, index) => (
          <li key={rule.id} className="step-editor__rule">
            <div className="row step-editor__rule-header">
              <span className="step-editor__rule-number" aria-hidden="true">
                {index + 1}
              </span>
              <div className="spacer">
                <label className="visually-hidden" htmlFor={`${id}-${rule.id}-label`}>
                  Branch {index + 1} name
                </label>
                <input
                  id={`${id}-${rule.id}-label`}
                  className="input"
                  placeholder={`Branch ${index + 1} name (optional)`}
                  value={rule.label ?? ''}
                  onChange={(e) => updateRule(index, { ...rule, label: e.target.value })}
                />
              </div>
              {rule.source && <span className="chip chip--accent">from {sourceLabel(rule.source.clauseIds)}</span>}
              <button
                type="button"
                className="btn btn--ghost btn--icon"
                disabled={index === 0}
                onClick={() => update({ rules: move(step.rules, index, -1) })}
                aria-label={`Move branch ${index + 1} up`}
              >
                ↑
              </button>
              <button
                type="button"
                className="btn btn--ghost btn--icon"
                disabled={index === step.rules.length - 1}
                onClick={() => update({ rules: move(step.rules, index, 1) })}
                aria-label={`Move branch ${index + 1} down`}
              >
                ↓
              </button>
              <button
                type="button"
                className="btn btn--danger btn--small"
                onClick={() => update({ rules: step.rules.filter((_, i) => i !== index) })}
                aria-label={`Remove branch ${index + 1}`}
              >
                Remove
              </button>
            </div>
            <ConditionBuilder
              legend={`Branch ${index + 1}: when…`}
              group={rule.when}
              fields={fieldChoices}
              onChange={(when) => updateRule(index, { ...rule, when })}
            />
            <TargetPicker label="…then go to" target={rule.goTo} workflow={workflow} onChange={(t) => t && updateRule(index, { ...rule, goTo: t })} />
            <p className="step-editor__rule-summary">
              <span className="step-editor__rule-summary-label">In plain words:</span> {ruleSentence(rule)}
            </p>
          </li>
        ))}
      </ol>
      <div className="stack">
        <div>
          <button type="button" className="btn" onClick={addRule}>
            + Add a branch
          </button>
        </div>
        <div className="step-editor__default">
          <TargetPicker
            label={step.rules.length > 0 ? 'Otherwise, go to' : 'Next, go to'}
            target={step.defaultNext}
            allowNone
            workflow={workflow}
            onChange={(t) => update({ defaultNext: t })}
          />
        </div>
      </div>
    </section>
  );
}
