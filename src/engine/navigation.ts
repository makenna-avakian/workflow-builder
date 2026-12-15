import { evaluateGroup, isEmptyAnswer } from './conditions';
import type { Answers, Step, StepTarget, Workflow } from './types';

export function findStep(workflow: Workflow, stepId: string): Step | undefined {
  return workflow.steps.find((s) => s.id === stepId);
}

export type NextResult =
  | { kind: 'step'; stepId: string; ruleId?: string }
  | { kind: 'end'; outcome?: string; ruleId?: string }
  | { kind: 'stuck'; reason: 'no-route' | 'missing-step'; stepId?: string };

function fromTarget(target: StepTarget, workflow: Workflow, ruleId?: string): NextResult {
  if (target.kind === 'end') return { kind: 'end', outcome: target.outcome, ruleId };
  if (!findStep(workflow, target.stepId)) {
    return { kind: 'stuck', reason: 'missing-step', stepId: target.stepId };
  }
  return { kind: 'step', stepId: target.stepId, ruleId };
}

/** Decides where to go after `step`: first matching rule, else the default route. */
export function nextFor(workflow: Workflow, step: Step, answers: Answers): NextResult {
  for (const rule of step.rules) {
    if (evaluateGroup(rule.when, answers)) return fromTarget(rule.goTo, workflow, rule.id);
  }
  if (step.defaultNext) return fromTarget(step.defaultNext, workflow);
  return { kind: 'stuck', reason: 'no-route' };
}

export interface SimulationResult {
  path: string[];
  result: NextResult;
  /** True when the walk stopped because it revisited a step (a loop). */
  looped: boolean;
}

/**
 * Walks the workflow from the start using a fixed set of answers.
 * Handy for tests and for "what path would this person take?" explanations.
 */
export function simulate(workflow: Workflow, answers: Answers, maxSteps = 200): SimulationResult {
  const path: string[] = [];
  let current = findStep(workflow, workflow.startStepId);
  if (!current) {
    return { path, result: { kind: 'stuck', reason: 'missing-step', stepId: workflow.startStepId }, looped: false };
  }
  const seen = new Set<string>();
  while (path.length < maxSteps) {
    if (seen.has(current.id)) {
      return { path, result: { kind: 'stuck', reason: 'no-route', stepId: current.id }, looped: true };
    }
    seen.add(current.id);
    path.push(current.id);
    const next = nextFor(workflow, current, answers);
    if (next.kind !== 'step') return { path, result: next, looped: false };
    const nextStep = findStep(workflow, next.stepId);
    if (!nextStep) return { path, result: { kind: 'stuck', reason: 'missing-step', stepId: next.stepId }, looped: false };
    current = nextStep;
  }
  return { path, result: { kind: 'stuck', reason: 'no-route' }, looped: true };
}

/** Returns a message per invalid field on this step; empty object means "good to go". */
export function validateStepAnswers(step: Step, answers: Answers): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const field of step.fields) {
    const value = answers[field.id];
    if (isEmptyAnswer(value)) {
      if (field.required) errors[field.id] = 'This one is required.';
      continue;
    }
    if (field.type === 'number') {
      const n = typeof value === 'number' ? value : Number(value);
      if (Number.isNaN(n)) {
        errors[field.id] = 'Please enter a number.';
      } else if (field.min !== undefined && n < field.min) {
        errors[field.id] = `Please enter ${field.min} or more.`;
      } else if (field.max !== undefined && n > field.max) {
        errors[field.id] = `Please enter ${field.max} or less.`;
      }
    }
    if (field.type === 'select' && field.options && !field.options.some((o) => o.value === value)) {
      errors[field.id] = 'Please pick one of the options.';
    }
  }
  return errors;
}

/**
 * Keeps only answers for steps on the path actually taken, so a branch you
 * backed out of cannot influence later rules.
 */
export function answersForPath(workflow: Workflow, path: string[], answers: Answers): Answers {
  const keep: Answers = {};
  for (const stepId of path) {
    const step = findStep(workflow, stepId);
    if (!step) continue;
    for (const field of step.fields) {
      if (field.id in answers) keep[field.id] = answers[field.id];
    }
  }
  return keep;
}
