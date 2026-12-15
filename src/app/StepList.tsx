import type { ValidationIssue, Workflow } from '../engine';

export interface StepListProps {
  workflow: Workflow;
  selectedStepId: string | null;
  previewStepId: string | null;
  issues: ValidationIssue[];
  onSelect: (stepId: string) => void;
  onAdd: () => void;
  onMove: (stepId: string, delta: number) => void;
  onMakeStart: (stepId: string) => void;
}

/** Ordered list of steps; order is just for editing, routes decide the real path. */
export function StepList({ workflow, selectedStepId, previewStepId, issues, onSelect, onAdd, onMove, onMakeStart }: StepListProps) {
  return (
    <nav className="step-list" aria-labelledby="step-list-heading">
      <div className="row">
        <h2 id="step-list-heading" className="step-list__heading">
          Steps
        </h2>
        <span className="spacer" />
        <button type="button" className="btn btn--small btn--primary" onClick={onAdd}>
          + Add step
        </button>
      </div>
      <ol className="step-list__items">
        {workflow.steps.map((step, index) => {
          const stepIssues = issues.filter((i) => i.stepIds.includes(step.id) && i.severity !== 'info');
          const errors = stepIssues.filter((i) => i.severity === 'error').length;
          const isStart = workflow.startStepId === step.id;
          const isSelected = selectedStepId === step.id;
          return (
            <li key={step.id} className="step-list__item" data-selected={isSelected}>
              <button
                type="button"
                className="step-list__select"
                aria-current={isSelected ? 'true' : undefined}
                onClick={() => onSelect(step.id)}
              >
                <span className="step-list__number" aria-hidden="true">
                  {index + 1}
                </span>
                <span className="step-list__title">{step.title || 'Untitled step'}</span>
                <span className="step-list__badges">
                  {isStart && <span className="chip">start</span>}
                  {previewStepId === step.id && <span className="chip chip--accent">previewing</span>}
                  {stepIssues.length > 0 && (
                    <span className={`chip step-list__issues ${errors > 0 ? 'step-list__issues--error' : ''}`}>
                      {errors > 0 ? `${errors} ✕` : `${stepIssues.length} !`}
                      <span className="visually-hidden">
                        {errors > 0 ? ` ${errors} problems` : ` ${stepIssues.length} heads-ups`}
                      </span>
                    </span>
                  )}
                </span>
              </button>
              {isSelected && (
                <div className="row step-list__tools">
                  <button type="button" className="btn btn--ghost btn--small" onClick={() => onMove(step.id, -1)} disabled={index === 0}>
                    ↑ Move up
                  </button>
                  <button
                    type="button"
                    className="btn btn--ghost btn--small"
                    onClick={() => onMove(step.id, 1)}
                    disabled={index === workflow.steps.length - 1}
                  >
                    ↓ Move down
                  </button>
                  {!isStart && (
                    <button type="button" className="btn btn--ghost btn--small" onClick={() => onMakeStart(step.id)}>
                      Make first step
                    </button>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
