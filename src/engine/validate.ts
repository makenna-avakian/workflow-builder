import { indexFields, operatorNeedsValue, OPERATORS_BY_TYPE } from './conditions';
import type { BranchRule, Step, StepTarget, Workflow } from './types';

export type IssueSeverity = 'error' | 'warning' | 'info';

export type IssueCode =
  | 'no-steps'
  | 'missing-start'
  | 'duplicate-step-id'
  | 'duplicate-field-id'
  | 'broken-link'
  | 'dead-end'
  | 'possible-dead-end'
  | 'no-exit'
  | 'unreachable'
  | 'cycle'
  | 'unknown-field'
  | 'field-not-yet-answered'
  | 'operator-mismatch'
  | 'incomplete-condition'
  | 'empty-rule'
  | 'empty-step'
  | 'select-without-options';

export interface ValidationIssue {
  /** Stable key, handy for React lists. */
  key: string;
  code: IssueCode;
  severity: IssueSeverity;
  message: string;
  /** Steps involved, in a meaningful order (e.g. around a loop). */
  stepIds: string[];
  fieldId?: string;
  ruleId?: string;
}

/** Outgoing edges of a step that point at steps that actually exist. */
export function outgoingStepIds(step: Step, existing: ReadonlySet<string>): string[] {
  const targets: StepTarget[] = step.rules.map((r) => r.goTo);
  if (step.defaultNext) targets.push(step.defaultNext);
  const out: string[] = [];
  for (const t of targets) {
    if (t.kind === 'step' && existing.has(t.stepId) && !out.includes(t.stepId)) out.push(t.stepId);
  }
  return out;
}

function canEnd(step: Step): boolean {
  return step.rules.some((r) => r.goTo.kind === 'end') || step.defaultNext?.kind === 'end';
}

/** Steps reachable from `from` (inclusive), following every possible branch. */
export function reachableFrom(workflow: Workflow, from: string): Set<string> {
  const existing = new Set(workflow.steps.map((s) => s.id));
  const byId = new Map(workflow.steps.map((s) => [s.id, s] as const));
  const seen = new Set<string>();
  if (!existing.has(from)) return seen;
  const queue = [from];
  while (queue.length > 0) {
    const id = queue.shift() as string;
    if (seen.has(id)) continue;
    seen.add(id);
    const step = byId.get(id);
    if (step) queue.push(...outgoingStepIds(step, existing));
  }
  return seen;
}

/**
 * Finds loops with a depth-first search. Each back edge closes one loop; loops
 * with the same set of steps are reported once.
 */
export function findCycles(workflow: Workflow): string[][] {
  const existing = new Set(workflow.steps.map((s) => s.id));
  const byId = new Map(workflow.steps.map((s) => [s.id, s] as const));
  const state = new Map<string, 'visiting' | 'done'>();
  const stack: string[] = [];
  const cycles: string[][] = [];
  const seenKeys = new Set<string>();

  const visit = (id: string) => {
    state.set(id, 'visiting');
    stack.push(id);
    const step = byId.get(id);
    for (const next of step ? outgoingStepIds(step, existing) : []) {
      const s = state.get(next);
      if (s === 'visiting') {
        const cycle = stack.slice(stack.indexOf(next));
        const key = [...cycle].sort().join('|');
        if (!seenKeys.has(key)) {
          seenKeys.add(key);
          cycles.push(cycle);
        }
      } else if (s === undefined) {
        visit(next);
      }
    }
    stack.pop();
    state.set(id, 'done');
  };

  // Start from the start step first so loops read in "user order".
  const order = [workflow.startStepId, ...workflow.steps.map((s) => s.id)];
  for (const id of order) {
    if (existing.has(id) && !state.has(id)) visit(id);
  }
  return cycles;
}

/** For each step, the set of steps that can reach it (its possible predecessors). */
function ancestorsOf(workflow: Workflow): Map<string, Set<string>> {
  const result = new Map<string, Set<string>>();
  for (const step of workflow.steps) result.set(step.id, new Set());
  for (const step of workflow.steps) {
    for (const reached of reachableFrom(workflow, step.id)) {
      if (reached !== step.id) result.get(reached)?.add(step.id);
    }
  }
  return result;
}

export function validateWorkflow(workflow: Workflow): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const push = (issue: Omit<ValidationIssue, 'key'>) => {
    const key = [issue.code, issue.stepIds.join('>'), issue.fieldId ?? '', issue.ruleId ?? ''].join(':');
    if (!issues.some((i) => i.key === key)) issues.push({ ...issue, key });
  };

  if (workflow.steps.length === 0) {
    push({
      code: 'no-steps',
      severity: 'error',
      message: 'This workflow has no steps yet. Add one to get growing.',
      stepIds: [],
    });
    return issues;
  }

  const titleOf = (id: string) => {
    const step = workflow.steps.find((s) => s.id === id);
    return step ? `“${step.title || 'Untitled step'}”` : `a missing step (${id})`;
  };

  // Duplicate ids.
  const stepIdCounts = new Map<string, number>();
  for (const s of workflow.steps) stepIdCounts.set(s.id, (stepIdCounts.get(s.id) ?? 0) + 1);
  for (const [id, count] of stepIdCounts) {
    if (count > 1) {
      push({ code: 'duplicate-step-id', severity: 'error', message: `${count} steps share the id “${id}”. Ids must be unique.`, stepIds: [id] });
    }
  }
  const fieldOwners = new Map<string, string[]>();
  for (const s of workflow.steps) {
    for (const f of s.fields) fieldOwners.set(f.id, [...(fieldOwners.get(f.id) ?? []), s.id]);
  }
  for (const [fieldId, owners] of fieldOwners) {
    if (owners.length > 1) {
      push({ code: 'duplicate-field-id', severity: 'error', message: `Two or more questions share the id “${fieldId}”. Ids must be unique.`, stepIds: owners, fieldId });
    }
  }

  const existing = new Set(workflow.steps.map((s) => s.id));
  if (!existing.has(workflow.startStepId)) {
    push({ code: 'missing-start', severity: 'error', message: 'The workflow’s first step is missing. Pick a new starting step.', stepIds: [] });
  }

  // Per-step checks: links, dead ends, content.
  for (const step of workflow.steps) {
    const checkTarget = (target: StepTarget, rule?: BranchRule) => {
      if (target.kind === 'step' && !existing.has(target.stepId)) {
        push({
          code: 'broken-link',
          severity: 'error',
          message: rule
            ? `A branch in ${titleOf(step.id)} goes to a step that isn’t in this workflow (it was deleted, or not accepted in review). Pick another step.`
            : `The “otherwise” route from ${titleOf(step.id)} goes to a step that isn’t in this workflow (it was deleted, or not accepted in review). Pick another step.`,
          stepIds: [step.id],
          ruleId: rule?.id,
        });
      }
    };
    step.rules.forEach((r) => checkTarget(r.goTo, r));
    if (step.defaultNext) checkTarget(step.defaultNext);

    if (!step.defaultNext) {
      if (step.rules.length === 0) {
        push({
          code: 'dead-end',
          severity: 'error',
          message: `${titleOf(step.id)} is a dead end: there’s no branch or “otherwise” route out of it. Choose where people go next.`,
          stepIds: [step.id],
        });
      } else {
        push({
          code: 'possible-dead-end',
          severity: 'warning',
          message: `${titleOf(step.id)} has no “otherwise” route. If none of its branches match, people get stuck.`,
          stepIds: [step.id],
        });
      }
    }

    if (step.fields.length === 0) {
      push({ code: 'empty-step', severity: 'info', message: `${titleOf(step.id)} doesn’t ask anything yet.`, stepIds: [step.id] });
    }
    for (const field of step.fields) {
      if (field.type === 'select' && (!field.options || field.options.length === 0)) {
        push({
          code: 'select-without-options',
          severity: 'warning',
          message: `“${field.label || 'Untitled question'}” is a dropdown with no options to choose from.`,
          stepIds: [step.id],
          fieldId: field.id,
        });
      }
    }
  }

  // Reachability from the start.
  const reachable = reachableFrom(workflow, workflow.startStepId);
  if (existing.has(workflow.startStepId)) {
    for (const step of workflow.steps) {
      if (!reachable.has(step.id)) {
        push({
          code: 'unreachable',
          severity: 'warning',
          message: `${titleOf(step.id)} can’t be reached from the first step, so nobody will ever see it. Route a branch to it, or delete it.`,
          stepIds: [step.id],
        });
      }
    }
  }

  // Loops.
  for (const cycle of findCycles(workflow)) {
    const route = [...cycle, cycle[0]].map(titleOf).join(' → ');
    push({
      code: 'cycle',
      severity: 'error',
      message: cycle.length === 1 ? `${titleOf(cycle[0])} can loop back to itself.` : `These steps can loop forever: ${route}.`,
      stepIds: cycle,
    });
  }

  // Steps that can never finish (every path ends in a dead end or a loop).
  // A broken link is already reported on its own and is fixed by re-pointing
  // it, so treat it as "might finish" rather than cascading a "nobody can
  // finish" error onto every step upstream of it (noisy mid-review, when
  // not-yet-accepted steps look like missing ones).
  const byId = new Map(workflow.steps.map((s) => [s.id, s] as const));
  const hasBrokenLink = (step: Step) =>
    [...step.rules.map((r) => r.goTo), ...(step.defaultNext ? [step.defaultNext] : [])].some(
      (t) => t.kind === 'step' && !existing.has(t.stepId),
    );
  const finishes = new Set<string>();
  let changed = true;
  while (changed) {
    changed = false;
    for (const step of workflow.steps) {
      if (finishes.has(step.id)) continue;
      if (canEnd(step) || hasBrokenLink(step) || outgoingStepIds(step, existing).some((id) => finishes.has(id))) {
        finishes.add(step.id);
        changed = true;
      }
    }
  }
  const deadEnds = new Set(issues.filter((i) => i.code === 'dead-end').flatMap((i) => i.stepIds));
  for (const step of workflow.steps) {
    if (!finishes.has(step.id) && reachable.has(step.id) && !deadEnds.has(step.id) && byId.has(step.id)) {
      push({
        code: 'no-exit',
        severity: 'error',
        message: `Every path from ${titleOf(step.id)} ends in a dead end or a loop, so nobody can finish. Make sure at least one route leads to “Finish the workflow”.`,
        stepIds: [step.id],
      });
    }
  }

  // Conditions: unknown fields, fields asked later, bad operators, missing values.
  const fields = indexFields(workflow);
  const ancestors = ancestorsOf(workflow);
  for (const step of workflow.steps) {
    for (const rule of step.rules) {
      if (rule.when.conditions.length === 0) {
        push({
          code: 'empty-rule',
          severity: 'warning',
          message: `A branch in ${titleOf(step.id)} has no conditions, so it always matches and the branches below it never run.`,
          stepIds: [step.id],
          ruleId: rule.id,
        });
      }
      for (const condition of rule.when.conditions) {
        const found = fields.get(condition.fieldId);
        if (!found) {
          push({
            code: 'unknown-field',
            severity: 'error',
            message: `A branch in ${titleOf(step.id)} checks a question that’s been removed. Pick a different question or remove the condition.`,
            stepIds: [step.id],
            ruleId: rule.id,
            fieldId: condition.fieldId,
          });
          continue;
        }
        const askedBefore = found.stepId === step.id || ancestors.get(step.id)?.has(found.stepId);
        if (!askedBefore) {
          push({
            code: 'field-not-yet-answered',
            severity: 'warning',
            message: `A branch in ${titleOf(step.id)} checks “${found.field.label}”, which is only asked later (or on another path). It will always be blank here.`,
            stepIds: [step.id, found.stepId],
            ruleId: rule.id,
            fieldId: condition.fieldId,
          });
        }
        if (!OPERATORS_BY_TYPE[found.field.type].includes(condition.operator)) {
          push({
            code: 'operator-mismatch',
            severity: 'error',
            message: `A branch in ${titleOf(step.id)} uses a comparison that doesn’t fit the “${found.field.label}” question’s answer type.`,
            stepIds: [step.id],
            ruleId: rule.id,
            fieldId: condition.fieldId,
          });
        }
        if (operatorNeedsValue(condition.operator) && (condition.value === undefined || condition.value === '')) {
          push({
            code: 'incomplete-condition',
            severity: 'warning',
            message: `A branch in ${titleOf(step.id)} compares “${found.field.label}” to… nothing yet. Add a value.`,
            stepIds: [step.id],
            ruleId: rule.id,
            fieldId: condition.fieldId,
          });
        }
      }
    }
  }

  const order: Record<IssueSeverity, number> = { error: 0, warning: 1, info: 2 };
  return issues.sort((a, b) => order[a.severity] - order[b.severity]);
}

export function summariseIssues(issues: ValidationIssue[]): Record<IssueSeverity, number> {
  return {
    error: issues.filter((i) => i.severity === 'error').length,
    warning: issues.filter((i) => i.severity === 'warning').length,
    info: issues.filter((i) => i.severity === 'info').length,
  };
}
