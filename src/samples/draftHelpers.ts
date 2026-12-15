import type {
  BranchRule,
  Condition,
  DraftFieldItem,
  DraftRuleItem,
  DraftStepItem,
  Field,
  StepTarget,
} from '../engine';

/** Tiny builders that keep the hand-written sample drafts readable. */

interface Meta {
  clauses: string[];
  confidence: number;
  rationale: string;
  uncertainty?: string;
}

export const toStep = (stepId: string): StepTarget => ({ kind: 'step', stepId });
export const finish = (outcome: string): StepTarget => ({ kind: 'end', outcome });

export function stepItem(
  id: string,
  title: string,
  description: string,
  defaultNext: StepTarget | null,
  meta: Meta,
): DraftStepItem {
  return {
    kind: 'step',
    id: `item-${id}`,
    step: { id, title, description, defaultNext },
    clauseIds: meta.clauses,
    confidence: meta.confidence,
    rationale: meta.rationale,
    uncertainty: meta.uncertainty,
  };
}

export function fieldItem(stepId: string, field: Field, meta: Meta): DraftFieldItem {
  return {
    kind: 'field',
    id: `item-${field.id}`,
    stepId,
    field,
    clauseIds: meta.clauses,
    confidence: meta.confidence,
    rationale: meta.rationale,
    uncertainty: meta.uncertainty,
  };
}

export function ruleItem(
  stepId: string,
  rule: { id: string; label: string; match?: 'all' | 'any'; conditions: Omit<Condition, 'id'>[]; goTo: StepTarget },
  meta: Meta,
): DraftRuleItem {
  const built: BranchRule = {
    id: rule.id,
    label: rule.label,
    when: {
      match: rule.match ?? 'all',
      conditions: rule.conditions.map((c, i) => ({ ...c, id: `${rule.id}-c${i + 1}` })),
    },
    goTo: rule.goTo,
  };
  return {
    kind: 'rule',
    id: `item-${rule.id}`,
    stepId,
    rule: built,
    clauseIds: meta.clauses,
    confidence: meta.confidence,
    rationale: meta.rationale,
    uncertainty: meta.uncertainty,
  };
}
