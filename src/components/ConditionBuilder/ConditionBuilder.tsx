import { useId } from 'react';
import type { Condition, ConditionGroup, ConditionValue, Field, Operator } from '../../engine';
import { createId, OPERATOR_LABELS, OPERATORS_BY_TYPE, operatorNeedsValue } from '../../engine';
import './ConditionBuilder.css';

/** A field that conditions can check, plus the title of the step that asks it. */
export interface FieldChoice {
  field: Field;
  stepTitle: string;
}

export interface ConditionBuilderProps {
  group: ConditionGroup;
  onChange: (group: ConditionGroup) => void;
  /** Every field the condition may reference, in workflow order. */
  fields: FieldChoice[];
  /** Visible legend for the fieldset, e.g. "When…". */
  legend?: string;
}

function ValueInput({
  field,
  condition,
  onChange,
  inputId,
}: {
  field: Field | undefined;
  condition: Condition;
  onChange: (value: ConditionValue | undefined) => void;
  inputId: string;
}) {
  const label = <label className="visually-hidden" htmlFor={inputId}>Value to compare</label>;
  const raw = condition.value === undefined ? '' : String(condition.value);

  if (field?.type === 'select') {
    return (
      <>
        {label}
        <select id={inputId} className="select" value={raw} onChange={(e) => onChange(e.target.value || undefined)}>
          <option value="">Choose…</option>
          {(field.options ?? []).map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </>
    );
  }
  if (field?.type === 'number') {
    return (
      <>
        {label}
        <input
          id={inputId}
          className="input"
          type="number"
          inputMode="decimal"
          value={raw}
          onChange={(e) => onChange(e.target.value === '' || Number.isNaN(Number(e.target.value)) ? undefined : Number(e.target.value))}
        />
      </>
    );
  }
  return (
    <>
      {label}
      <input
        id={inputId}
        className="input"
        type={field?.type === 'date' ? 'date' : 'text'}
        value={raw}
        onChange={(e) => onChange(e.target.value === '' ? undefined : e.target.value)}
      />
    </>
  );
}

/**
 * Edits an AND/OR group of conditions in plain language:
 * "When [all ▾] of these are true: [Employees ▾] [is at least ▾] [50]".
 */
export function ConditionBuilder({ group, onChange, fields, legend = 'When…' }: ConditionBuilderProps) {
  const id = useId();
  const fieldById = new Map(fields.map((f) => [f.field.id, f.field] as const));

  const updateCondition = (index: number, patch: Partial<Condition>) => {
    const conditions = group.conditions.map((c, i) => (i === index ? { ...c, ...patch } : c));
    onChange({ ...group, conditions });
  };

  const changeField = (index: number, fieldId: string) => {
    const field = fieldById.get(fieldId);
    const operator: Operator = field ? OPERATORS_BY_TYPE[field.type][0] : 'isNotEmpty';
    const conditions = group.conditions.map((c, i) => (i === index ? { id: c.id, fieldId, operator } : c));
    onChange({ ...group, conditions });
  };

  const addCondition = () => {
    const first = fields[0]?.field;
    const condition: Condition = {
      id: createId('cond'),
      fieldId: first?.id ?? '',
      operator: first ? OPERATORS_BY_TYPE[first.type][0] : 'isNotEmpty',
    };
    onChange({ ...group, conditions: [...group.conditions, condition] });
  };

  const removeCondition = (index: number) => {
    onChange({ ...group, conditions: group.conditions.filter((_, i) => i !== index) });
  };

  // Group fields by the step that asks them, for <optgroup>s.
  const byStep = new Map<string, Field[]>();
  for (const { field, stepTitle } of fields) byStep.set(stepTitle, [...(byStep.get(stepTitle) ?? []), field]);

  return (
    <fieldset className="condition-builder">
      <legend className="condition-builder__legend">{legend}</legend>

      <div className="row condition-builder__match">
        <label htmlFor={`${id}-match`}>Match</label>
        <select
          id={`${id}-match`}
          className="select condition-builder__match-select"
          value={group.match}
          onChange={(e) => onChange({ ...group, match: e.target.value as ConditionGroup['match'] })}
        >
          <option value="all">all</option>
          <option value="any">any</option>
        </select>
        <span>of these conditions:</span>
      </div>

      {group.conditions.length === 0 && (
        <p className="hint condition-builder__empty">No conditions yet, so this always matches. Add one below.</p>
      )}

      <ol className="condition-builder__list">
        {group.conditions.map((condition, index) => {
          const field = fieldById.get(condition.fieldId);
          const operators = field ? OPERATORS_BY_TYPE[field.type] : (Object.keys(OPERATOR_LABELS) as Operator[]);
          const rowId = `${id}-${condition.id}`;
          return (
            <li key={condition.id} className="condition-builder__row" aria-label={`Condition ${index + 1}`}>
              {index > 0 && (
                <span className="condition-builder__joiner" aria-hidden="true">
                  {group.match === 'all' ? 'and' : 'or'}
                </span>
              )}
              <div className="condition-builder__controls">
                <label className="visually-hidden" htmlFor={`${rowId}-field`}>
                  Question to check
                </label>
                <select
                  id={`${rowId}-field`}
                  className="select"
                  value={field ? condition.fieldId : ''}
                  aria-invalid={!field}
                  onChange={(e) => changeField(index, e.target.value)}
                >
                  {!field && <option value="">(removed question)</option>}
                  {[...byStep.entries()].map(([stepTitle, stepFields]) => (
                    <optgroup key={stepTitle} label={stepTitle}>
                      {stepFields.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.label || 'Untitled question'}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>

                <label className="visually-hidden" htmlFor={`${rowId}-op`}>
                  Comparison
                </label>
                <select
                  id={`${rowId}-op`}
                  className="select"
                  value={condition.operator}
                  onChange={(e) => {
                    const operator = e.target.value as Operator;
                    updateCondition(index, operatorNeedsValue(operator) ? { operator } : { operator, value: undefined });
                  }}
                >
                  {operators.map((op) => (
                    <option key={op} value={op}>
                      {OPERATOR_LABELS[op]}
                    </option>
                  ))}
                </select>

                {operatorNeedsValue(condition.operator) && (
                  <ValueInput
                    field={field}
                    condition={condition}
                    inputId={`${rowId}-value`}
                    onChange={(value) => updateCondition(index, { value })}
                  />
                )}

                <button
                  type="button"
                  className="btn btn--ghost btn--icon"
                  onClick={() => removeCondition(index)}
                  aria-label={`Remove condition ${index + 1}`}
                >
                  ✕
                </button>
              </div>
            </li>
          );
        })}
      </ol>

      <button type="button" className="btn btn--small" onClick={addCondition} disabled={fields.length === 0}>
        + Add condition
      </button>
      {fields.length === 0 && <p className="hint">Add a question first. Branches decide where to go based on the answers.</p>}
    </fieldset>
  );
}
