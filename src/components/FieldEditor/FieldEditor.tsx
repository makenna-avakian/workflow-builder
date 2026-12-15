import { useId } from 'react';
import type { Field, FieldType, SelectOption } from '../../engine';
import { slugify } from '../../engine';
import './FieldEditor.css';

export const FIELD_TYPE_LABELS: Record<FieldType, string> = {
  text: 'Short text',
  number: 'Number',
  select: 'Dropdown',
  yesno: 'Yes / no',
  date: 'Date',
};

export interface FieldEditorProps {
  field: Field;
  onChange: (field: Field) => void;
  onRemove?: () => void;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
  /** e.g. "§ 4(b)": shown when the field was drafted from a source clause. */
  sourceLabel?: string;
}

/** Keeps existing option values stable when labels are unchanged, so rules don't break. */
export function optionsFromText(text: string, previous: SelectOption[] = []): SelectOption[] {
  const used = new Set<string>();
  const options: SelectOption[] = [];
  for (const line of text.split('\n')) {
    const label = line.trim();
    if (!label) continue;
    const existing = previous.find((o) => o.label === label);
    let value = existing?.value ?? (slugify(label) || 'option');
    let n = 2;
    while (used.has(value)) value = `${existing?.value ?? slugify(label)}-${n++}`;
    used.add(value);
    options.push({ value, label });
  }
  return options;
}

const parseOptionalNumber = (raw: string): number | undefined => (raw.trim() === '' || Number.isNaN(Number(raw)) ? undefined : Number(raw));

export function FieldEditor({ field, onChange, onRemove, onMoveUp, onMoveDown, sourceLabel }: FieldEditorProps) {
  const id = useId();
  const update = (patch: Partial<Field>) => onChange({ ...field, ...patch });

  const changeType = (type: FieldType) => {
    const next: Field = { ...field, type };
    if (type !== 'select') delete next.options;
    else if (!next.options?.length) next.options = [{ value: 'option-1', label: 'Option 1' }];
    if (type !== 'number') {
      delete next.min;
      delete next.max;
    }
    onChange(next);
  };

  return (
    <div className="field-editor" role="group" aria-labelledby={`${id}-heading`}>
      <div className="field-editor__header">
        <h4 id={`${id}-heading`} className="field-editor__title">
          <span className="chip">{FIELD_TYPE_LABELS[field.type]}</span>
          <span className="field-editor__name">{field.label || 'Untitled question'}</span>
        </h4>
        {sourceLabel && <span className="chip chip--accent">from {sourceLabel}</span>}
        <div className="row field-editor__actions">
          {onMoveUp && (
            <button type="button" className="btn btn--ghost btn--icon" onClick={onMoveUp} aria-label={`Move “${field.label}” up`}>
              ↑
            </button>
          )}
          {onMoveDown && (
            <button type="button" className="btn btn--ghost btn--icon" onClick={onMoveDown} aria-label={`Move “${field.label}” down`}>
              ↓
            </button>
          )}
          {onRemove && (
            <button type="button" className="btn btn--danger btn--small" onClick={onRemove} aria-label={`Remove question “${field.label}”`}>
              Remove
            </button>
          )}
        </div>
      </div>

      <div className="field-editor__grid">
        <div className="field-editor__wide">
          <label className="label" htmlFor={`${id}-label`}>
            Question
          </label>
          <input id={`${id}-label`} className="input" value={field.label} onChange={(e) => update({ label: e.target.value })} />
        </div>
        <div>
          <label className="label" htmlFor={`${id}-type`}>
            Answer type
          </label>
          <select id={`${id}-type`} className="select" value={field.type} onChange={(e) => changeType(e.target.value as FieldType)}>
            {(Object.keys(FIELD_TYPE_LABELS) as FieldType[]).map((t) => (
              <option key={t} value={t}>
                {FIELD_TYPE_LABELS[t]}
              </option>
            ))}
          </select>
        </div>
        <div className="field-editor__wide">
          <label className="label" htmlFor={`${id}-help`}>
            Help text <span className="hint">(optional)</span>
          </label>
          <input
            id={`${id}-help`}
            className="input"
            value={field.helpText ?? ''}
            onChange={(e) => update({ helpText: e.target.value || undefined })}
          />
        </div>
        <div className="field-editor__check">
          <label className="checkbox">
            <input type="checkbox" checked={Boolean(field.required)} onChange={(e) => update({ required: e.target.checked || undefined })} />
            Required
          </label>
        </div>

        {field.type === 'number' && (
          <>
            <div>
              <label className="label" htmlFor={`${id}-min`}>
                Minimum
              </label>
              <input
                id={`${id}-min`}
                className="input"
                type="number"
                value={field.min ?? ''}
                onChange={(e) => update({ min: parseOptionalNumber(e.target.value) })}
              />
            </div>
            <div>
              <label className="label" htmlFor={`${id}-max`}>
                Maximum
              </label>
              <input
                id={`${id}-max`}
                className="input"
                type="number"
                value={field.max ?? ''}
                onChange={(e) => update({ max: parseOptionalNumber(e.target.value) })}
              />
            </div>
          </>
        )}

        {field.type === 'select' && (
          <div className="field-editor__wide">
            <label className="label" htmlFor={`${id}-options`}>
              Options
            </label>
            <textarea
              key={field.id}
              id={`${id}-options`}
              className="textarea"
              aria-describedby={`${id}-options-hint`}
              defaultValue={(field.options ?? []).map((o) => o.label).join('\n')}
              onBlur={(e) => update({ options: optionsFromText(e.target.value, field.options) })}
            />
            <p id={`${id}-options-hint`} className="hint">
              One option per line. Changes apply when you leave the box.
            </p>
          </div>
        )}
      </div>
      <p className="field-editor__id hint">
        Field id: <code>{field.id}</code>
      </p>
    </div>
  );
}
