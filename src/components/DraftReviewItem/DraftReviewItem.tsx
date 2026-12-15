import { useEffect, useId, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import type { ConditionValue, DraftItem, Field, ReviewDecision, StepTarget } from '../../engine';
import { describeCondition, describeGroup, describeTarget, draftItemTitle, needsReview, operatorNeedsValue } from '../../engine';
import { ConfidenceBadge } from '../ConfidenceBadge/ConfidenceBadge';
import { FIELD_TYPE_LABELS } from '../FieldEditor/FieldEditor';
import './DraftReviewItem.css';

export interface DraftReviewItemProps {
  item: DraftItem;
  decision: ReviewDecision;
  onDecide: (decision: ReviewDecision) => void;
  /** Whether this item's source clauses are currently highlighted. */
  isActive?: boolean;
  /** Highlight this item's source clauses. */
  onActivate?: () => void;
  clauseLabel?: (clauseId: string) => string;
  stepTitle?: (stepId: string) => string;
  /** Fields known in the draft, to describe rule conditions in plain English. */
  fields?: Map<string, { field: Field }>;
}

const KIND_LABEL = { step: 'Step', field: 'Question', rule: 'Branch' } as const;
const STATUS_LABEL = { pending: 'Awaiting review', accepted: 'Accepted', edited: 'Edited & accepted', rejected: 'Rejected' } as const;

function EditForm({
  item,
  onSave,
  onCancel,
  fields,
}: {
  item: DraftItem;
  onSave: (item: DraftItem) => void;
  onCancel: () => void;
  fields: Map<string, { field: Field }>;
}) {
  const id = useId();
  const [draft, setDraft] = useState<DraftItem>(item);
  const firstInput = useRef<HTMLInputElement>(null);
  useEffect(() => firstInput.current?.focus(), []);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    onSave(draft);
  };

  return (
    <form className="draft-review__edit stack" onSubmit={submit} aria-label={`Edit ${KIND_LABEL[item.kind].toLowerCase()}`}>
      {draft.kind === 'step' && (
        <>
          <div>
            <label className="label" htmlFor={`${id}-title`}>
              Step title
            </label>
            <input
              ref={firstInput}
              id={`${id}-title`}
              className="input"
              value={draft.step.title}
              onChange={(e) => setDraft({ ...draft, step: { ...draft.step, title: e.target.value } })}
            />
          </div>
          <div>
            <label className="label" htmlFor={`${id}-desc`}>
              Intro text
            </label>
            <input
              id={`${id}-desc`}
              className="input"
              value={draft.step.description ?? ''}
              onChange={(e) => setDraft({ ...draft, step: { ...draft.step, description: e.target.value || undefined } })}
            />
          </div>
        </>
      )}

      {draft.kind === 'field' && (
        <>
          <div>
            <label className="label" htmlFor={`${id}-label`}>
              Question
            </label>
            <input
              ref={firstInput}
              id={`${id}-label`}
              className="input"
              value={draft.field.label}
              onChange={(e) => setDraft({ ...draft, field: { ...draft.field, label: e.target.value } })}
            />
          </div>
          <div>
            <label className="label" htmlFor={`${id}-help`}>
              Help text
            </label>
            <input
              id={`${id}-help`}
              className="input"
              value={draft.field.helpText ?? ''}
              onChange={(e) => setDraft({ ...draft, field: { ...draft.field, helpText: e.target.value || undefined } })}
            />
          </div>
          <label className="checkbox">
            <input
              type="checkbox"
              checked={Boolean(draft.field.required)}
              onChange={(e) => setDraft({ ...draft, field: { ...draft.field, required: e.target.checked || undefined } })}
            />
            Required
          </label>
        </>
      )}

      {draft.kind === 'rule' && (
        <>
          <div>
            <label className="label" htmlFor={`${id}-rule-label`}>
              Branch name
            </label>
            <input
              ref={firstInput}
              id={`${id}-rule-label`}
              className="input"
              value={draft.rule.label ?? ''}
              onChange={(e) => setDraft({ ...draft, rule: { ...draft.rule, label: e.target.value } })}
            />
          </div>
          {draft.rule.when.conditions.map((condition, index) =>
            operatorNeedsValue(condition.operator) ? (
              <div key={condition.id}>
                <label className="label" htmlFor={`${id}-${condition.id}`}>
                  Value for: {describeCondition({ ...condition, value: undefined }, fields).replace(/ …$/, '')}
                </label>
                <input
                  id={`${id}-${condition.id}`}
                  className="input"
                  value={condition.value === undefined ? '' : String(condition.value)}
                  onChange={(e) => {
                    const raw = e.target.value;
                    const value: ConditionValue | undefined =
                      typeof condition.value === 'number' && raw.trim() !== '' && !Number.isNaN(Number(raw)) ? Number(raw) : raw || undefined;
                    const conditions = draft.rule.when.conditions.map((c, i) => (i === index ? { ...c, value } : c));
                    setDraft({ ...draft, rule: { ...draft.rule, when: { ...draft.rule.when, conditions } } });
                  }}
                />
              </div>
            ) : null,
          )}
          <p className="hint">Need bigger changes? Accept it, then fine-tune the branch in the builder.</p>
        </>
      )}

      <div className="row">
        <button type="submit" className="btn btn--primary btn--small">
          Save & accept
        </button>
        <button type="button" className="btn btn--small" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

/**
 * One AI-drafted step, question or branch, waiting for a human decision.
 * Nothing enters the workflow until someone accepts (or edits) it.
 */
export function DraftReviewItem({
  item: original,
  decision,
  onDecide,
  isActive = false,
  onActivate,
  clauseLabel = (id) => id,
  stepTitle = (id) => id,
  fields = new Map(),
}: DraftReviewItemProps) {
  const headingId = useId();
  const [editing, setEditing] = useState(false);
  const editButton = useRef<HTMLButtonElement>(null);
  const item = decision.status === 'edited' ? decision.item : original;
  const flagged = needsReview(original);
  const target = (t: StepTarget | null) => describeTarget(t, (sid) => `“${stepTitle(sid)}”`);

  const finishEditing = (next?: DraftItem) => {
    setEditing(false);
    if (next) onDecide({ status: 'edited', item: next });
    requestAnimationFrame(() => editButton.current?.focus());
  };

  let summary: string;
  if (item.kind === 'step') summary = `${item.step.description ? `${item.step.description} ` : ''}Then → ${target(item.step.defaultNext)}.`;
  else if (item.kind === 'field')
    summary = `${FIELD_TYPE_LABELS[item.field.type]}${item.field.required ? ', required' : ''} · in “${stepTitle(item.stepId)}”${
      item.field.options ? ` · options: ${item.field.options.map((o) => o.label).join(', ')}` : ''
    }`;
  else summary = `In “${stepTitle(item.stepId)}”: when ${describeGroup(item.rule.when, fields)} → ${target(item.rule.goTo)}.`;

  return (
    <article
      className={`draft-review draft-review--${decision.status}${isActive ? ' draft-review--active' : ''}${flagged ? ' draft-review--flagged' : ''}`}
      aria-labelledby={headingId}
    >
      <header className="draft-review__header">
        <span className={`chip draft-review__kind draft-review__kind--${item.kind}`}>{KIND_LABEL[item.kind]}</span>
        <h3 id={headingId} className="draft-review__title">
          {draftItemTitle(item)}
        </h3>
        <ConfidenceBadge score={original.confidence} uncertainty={original.uncertainty} />
      </header>

      <p className="draft-review__summary">{summary}</p>

      {original.uncertainty && (
        <div className="draft-review__uncertainty">
          <strong>Why it needs a human look:</strong> {original.uncertainty}
        </div>
      )}
      {original.rationale && (
        <p className="draft-review__rationale">
          <span className="draft-review__rationale-label">AI’s reasoning:</span> {original.rationale}
        </p>
      )}

      <div className="row draft-review__sources">
        <span className="hint">Source:</span>
        {original.clauseIds.map((cid) => (
          <span key={cid} className="chip chip--accent">
            {clauseLabel(cid)}
          </span>
        ))}
        {onActivate && (
          <button type="button" className="btn btn--ghost btn--small" aria-pressed={isActive} onClick={onActivate}>
            {isActive ? 'Showing in source' : 'Show in source'}
          </button>
        )}
      </div>

      {editing ? (
        <EditForm item={item} fields={fields} onSave={(next) => finishEditing(next)} onCancel={() => finishEditing()} />
      ) : (
        <footer className="draft-review__footer">
          <p className="draft-review__status" aria-live="polite">
            <span className={`draft-review__dot draft-review__dot--${decision.status}`} aria-hidden="true" />
            {STATUS_LABEL[decision.status]}
          </p>
          <div className="row">
            {decision.status === 'pending' ? (
              <>
                <button type="button" className="btn btn--primary btn--small" onClick={() => onDecide({ status: 'accepted' })}>
                  Accept
                </button>
                <button ref={editButton} type="button" className="btn btn--small" onClick={() => setEditing(true)}>
                  Edit
                </button>
                <button type="button" className="btn btn--danger btn--small" onClick={() => onDecide({ status: 'rejected' })}>
                  Reject
                </button>
              </>
            ) : (
              <>
                {decision.status !== 'rejected' && (
                  <button ref={editButton} type="button" className="btn btn--small" onClick={() => setEditing(true)}>
                    Edit
                  </button>
                )}
                <button type="button" className="btn btn--ghost btn--small" onClick={() => onDecide({ status: 'pending' })}>
                  Undo
                </button>
              </>
            )}
          </div>
        </footer>
      )}
    </article>
  );
}
