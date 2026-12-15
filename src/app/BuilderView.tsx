import { useCallback, useId, useMemo, useState } from 'react';
import type { ChangeEvent } from 'react';
import type { Step, Workflow } from '../engine';
import { createId, parseWorkflowJson, serializeWorkflow, slugify, validateWorkflow } from '../engine';
import { StepEditor, ValidationPanel, WizardPreview } from '../components';
import { starterWorkflow } from '../samples';
import { StepList } from './StepList';

export interface BuilderViewProps {
  workflow: Workflow;
  onChange: (workflow: Workflow) => void;
  saveMessage: string;
}

function download(filename: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

export function BuilderView({ workflow, onChange, saveMessage }: BuilderViewProps) {
  const id = useId();
  const [selectedId, setSelectedId] = useState<string | null>(workflow.startStepId);
  const [previewStepId, setPreviewStepId] = useState<string | null>(null);
  const [importErrors, setImportErrors] = useState<string[]>([]);
  const issues = useMemo(() => validateWorkflow(workflow), [workflow]);
  const onActiveStepChange = useCallback((stepId: string | null) => setPreviewStepId(stepId), []);

  const selected = workflow.steps.find((s) => s.id === selectedId) ?? workflow.steps[0];
  const titleOf = (stepId: string) => workflow.steps.find((s) => s.id === stepId)?.title || 'Untitled step';

  const updateStep = (step: Step) => onChange({ ...workflow, steps: workflow.steps.map((s) => (s.id === step.id ? step : s)) });

  const addStep = () => {
    const step: Step = { id: createId('step'), title: `Step ${workflow.steps.length + 1}`, fields: [], rules: [], defaultNext: { kind: 'end' } };
    onChange({ ...workflow, startStepId: workflow.steps.length === 0 ? step.id : workflow.startStepId, steps: [...workflow.steps, step] });
    setSelectedId(step.id);
  };

  const deleteStep = (step: Step) => {
    if (!window.confirm(`Delete “${step.title || 'Untitled step'}”? Routes pointing to it will show up in the health check.`)) return;
    const steps = workflow.steps.filter((s) => s.id !== step.id);
    onChange({ ...workflow, steps, startStepId: workflow.startStepId === step.id ? steps[0]?.id ?? '' : workflow.startStepId });
    setSelectedId(steps[0]?.id ?? null);
  };

  const moveStep = (stepId: string, delta: number) => {
    const index = workflow.steps.findIndex((s) => s.id === stepId);
    const target = index + delta;
    if (index < 0 || target < 0 || target >= workflow.steps.length) return;
    const steps = [...workflow.steps];
    const [step] = steps.splice(index, 1);
    steps.splice(target, 0, step);
    onChange({ ...workflow, steps });
  };

  const onImport = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    let text: string;
    try {
      text = await file.text();
    } catch {
      setImportErrors(['Couldn’t read that file.']);
      return;
    }
    const parsed = parseWorkflowJson(text);
    if (!parsed.ok) {
      setImportErrors(parsed.errors.slice(0, 6));
      return;
    }
    if (!window.confirm(`Replace “${workflow.name}” with “${parsed.value.name}”?`)) return;
    setImportErrors([]);
    onChange(parsed.value);
    setSelectedId(parsed.value.startStepId);
  };

  const resetToExample = () => {
    if (!window.confirm('Replace your workflow with the café seating example? Export first if you want to keep it.')) return;
    onChange(starterWorkflow);
    setSelectedId(starterWorkflow.startStepId);
  };

  const startBlank = () => {
    if (!window.confirm('Start a blank workflow? Export first if you want to keep this one.')) return;
    const step: Step = { id: createId('step'), title: 'Welcome', fields: [], rules: [], defaultNext: { kind: 'end' } };
    onChange({ schemaVersion: 1, id: createId('wf'), name: 'Untitled workflow', startStepId: step.id, steps: [step] });
    setSelectedId(step.id);
  };

  return (
    <div className="builder">
      <div className="builder__toolbar card">
        <div className="builder__name">
          <label className="label" htmlFor={`${id}-name`}>
            Workflow name
          </label>
          <input id={`${id}-name`} className="input" value={workflow.name} onChange={(e) => onChange({ ...workflow, name: e.target.value })} />
        </div>
        <div className="row builder__actions">
          <label className="btn btn--small builder__import">
            Import JSON
            <input type="file" accept="application/json,.json" className="visually-hidden" onChange={onImport} />
          </label>
          <button type="button" className="btn btn--small" onClick={() => download(`${slugify(workflow.name) || 'workflow'}.json`, serializeWorkflow(workflow))}>
            Export JSON
          </button>
          <button type="button" className="btn btn--small btn--ghost" onClick={resetToExample}>
            Load example
          </button>
          <button type="button" className="btn btn--small btn--ghost" onClick={startBlank}>
            Start blank
          </button>
          <p className="hint builder__save" role="status">
            {saveMessage}
          </p>
        </div>
        {importErrors.length > 0 && (
          <div className="banner banner--error builder__import-errors" role="alert">
            <div>
              <strong>That file didn’t import.</strong>
              <ul>
                {importErrors.map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
            </div>
            <button type="button" className="btn btn--small" onClick={() => setImportErrors([])}>
              Dismiss
            </button>
          </div>
        )}
      </div>

      <div className="builder__columns">
        <aside className="builder__sidebar stack">
          <div className="card">
            <StepList
              workflow={workflow}
              selectedStepId={selected?.id ?? null}
              previewStepId={previewStepId}
              issues={issues}
              onSelect={setSelectedId}
              onAdd={addStep}
              onMove={moveStep}
              onMakeStart={(stepId) => onChange({ ...workflow, startStepId: stepId })}
            />
          </div>
          <div className="card">
            <ValidationPanel issues={issues} onSelectStep={setSelectedId} stepTitle={titleOf} />
          </div>
        </aside>

        <section className="builder__editor card" aria-label="Step editor">
          {selected ? (
            <StepEditor
              key={selected.id}
              step={selected}
              workflow={workflow}
              onChange={updateStep}
              onDelete={() => deleteStep(selected)}
              sourceDocument={workflow.sourceDocument}
            />
          ) : (
            <div className="stack">
              <h2>No steps yet</h2>
              <p className="hint">Every great workflow starts with a single step.</p>
              <div>
                <button type="button" className="btn btn--primary" onClick={addStep}>
                  + Add the first step
                </button>
              </div>
            </div>
          )}
        </section>

        <aside id="preview" tabIndex={-1} className="builder__preview" aria-label="Live preview: fill it out as an applicant">
          <WizardPreview workflow={workflow} onActiveStepChange={onActiveStepChange} />
        </aside>
      </div>
    </div>
  );
}
