import { describe, expect, it } from 'vitest';
import { answersForPath, nextFor, simulate, validateStepAnswers } from './navigation';
import { end, go, makeField, makeRule, makeStep, makeWorkflow } from './testUtils';

// The classic: "if employees >= 50, show step 4".
const workflow = makeWorkflow([
  makeStep('s1', {
    fields: [makeField('employees', 'number', { required: true, min: 0 }), makeField('food', 'yesno')],
    rules: [
      makeRule('r-food', go('s3'), [{ fieldId: 'food', operator: 'isTrue' }]),
      makeRule('r-big', go('s4'), [{ fieldId: 'employees', operator: 'gte', value: 50 }]),
    ],
    defaultNext: go('s2'),
  }),
  makeStep('s2', { defaultNext: end('Small and simple') }),
  makeStep('s3', { rules: [makeRule('r-big-2', go('s4'), [{ fieldId: 'employees', operator: 'gte', value: 50 }])], defaultNext: go('s2') }),
  makeStep('s4', { defaultNext: end('Big') }),
]);

describe('nextFor', () => {
  it('takes the first matching rule, in order', () => {
    const s1 = workflow.steps[0];
    expect(nextFor(workflow, s1, { employees: 80, food: true })).toEqual({ kind: 'step', stepId: 's3', ruleId: 'r-food' });
    expect(nextFor(workflow, s1, { employees: 80, food: false })).toEqual({ kind: 'step', stepId: 's4', ruleId: 'r-big' });
  });

  it('falls back to the default route', () => {
    expect(nextFor(workflow, workflow.steps[0], { employees: 3 })).toEqual({ kind: 'step', stepId: 's2', ruleId: undefined });
  });

  it('reports being stuck when there is no route or the target is missing', () => {
    const wf = makeWorkflow([makeStep('a'), makeStep('b', { defaultNext: go('ghost') })]);
    expect(nextFor(wf, wf.steps[0], {})).toEqual({ kind: 'stuck', reason: 'no-route' });
    expect(nextFor(wf, wf.steps[1], {})).toEqual({ kind: 'stuck', reason: 'missing-step', stepId: 'ghost' });
  });
});

describe('simulate', () => {
  it('walks the whole path for a set of answers', () => {
    expect(simulate(workflow, { employees: 10 })).toMatchObject({ path: ['s1', 's2'], result: { kind: 'end', outcome: 'Small and simple' } });
    expect(simulate(workflow, { employees: 60, food: true })).toMatchObject({ path: ['s1', 's3', 's4'], result: { kind: 'end', outcome: 'Big' } });
  });

  it('stops on loops instead of spinning forever', () => {
    const loop = makeWorkflow([makeStep('a', { defaultNext: go('b') }), makeStep('b', { defaultNext: go('a') })]);
    const result = simulate(loop, {});
    expect(result.looped).toBe(true);
    expect(result.path).toEqual(['a', 'b']);
  });

  it('reports a missing start step', () => {
    expect(simulate(makeWorkflow([makeStep('a')], 'nope'), {}).result).toEqual({ kind: 'stuck', reason: 'missing-step', stepId: 'nope' });
  });
});

describe('validateStepAnswers', () => {
  const step = makeStep('s', {
    fields: [
      makeField('name', 'text', { required: true }),
      makeField('n', 'number', { min: 1, max: 10 }),
      makeField('pick', 'select', { options: [{ value: 'a', label: 'A' }] }),
    ],
  });

  it('flags required, range and option problems', () => {
    expect(validateStepAnswers(step, { n: 0, pick: 'z' })).toEqual({
      name: 'This one is required.',
      n: 'Please enter 1 or more.',
      pick: 'Please pick one of the options.',
    });
    expect(validateStepAnswers(step, { name: 'ok', n: 11 })).toEqual({ n: 'Please enter 10 or less.' });
  });

  it('passes valid answers and ignores optional blanks', () => {
    expect(validateStepAnswers(step, { name: 'Bean There', n: 5, pick: 'a' })).toEqual({});
    expect(validateStepAnswers(step, { name: 'Bean There' })).toEqual({});
  });
});

describe('answersForPath', () => {
  it('drops answers from branches the user backed out of', () => {
    const answers = { employees: 60, food: true };
    const wf = makeWorkflow([
      makeStep('a', { fields: [makeField('employees', 'number')], defaultNext: go('b') }),
      makeStep('b', { fields: [makeField('food', 'yesno')], defaultNext: end() }),
    ]);
    expect(answersForPath(wf, ['a'], answers)).toEqual({ employees: 60 });
  });
});
