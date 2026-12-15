import type { BranchRule, Condition, Field, Step, StepTarget, Workflow } from './types';

/** Compact builders for tests and stories. */

export const go = (stepId: string): StepTarget => ({ kind: 'step', stepId });
export const end = (outcome?: string): StepTarget => ({ kind: 'end', outcome });

export function makeStep(id: string, partial: Partial<Step> = {}): Step {
  return { id, title: partial.title ?? id, fields: [], rules: [], defaultNext: null, ...partial };
}

export function makeField(id: string, type: Field['type'] = 'text', partial: Partial<Field> = {}): Field {
  return { id, label: partial.label ?? id, type, ...partial };
}

export function makeRule(id: string, goTo: StepTarget, conditions: Omit<Condition, 'id'>[], match: 'all' | 'any' = 'all'): BranchRule {
  return { id, goTo, when: { match, conditions: conditions.map((c, i) => ({ ...c, id: `${id}-${i}` })) } };
}

export function makeWorkflow(steps: Step[], startStepId = steps[0]?.id ?? ''): Workflow {
  return { schemaVersion: 1, id: 'wf', name: 'Test workflow', startStepId, steps };
}
