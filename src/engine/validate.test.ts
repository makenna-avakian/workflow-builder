import { describe, expect, it } from 'vitest';
import { findCycles, reachableFrom, summariseIssues, validateWorkflow } from './validate';
import type { IssueCode } from './validate';
import { end, go, makeField, makeRule, makeStep, makeWorkflow } from './testUtils';
import type { Workflow } from './types';

const codes = (wf: Workflow): IssueCode[] => validateWorkflow(wf).map((i) => i.code);

const healthy = makeWorkflow([
  makeStep('start', {
    fields: [makeField('emp', 'number')],
    rules: [makeRule('big', go('big'), [{ fieldId: 'emp', operator: 'gte', value: 50 }])],
    defaultNext: go('finish'),
  }),
  makeStep('big', { fields: [makeField('coord', 'text')], defaultNext: go('finish') }),
  makeStep('finish', { fields: [makeField('date', 'date')], defaultNext: end('Done') }),
]);

describe('validateWorkflow', () => {
  it('finds nothing wrong with a healthy branching workflow', () => {
    expect(validateWorkflow(healthy)).toEqual([]);
  });

  it('flags an empty workflow', () => {
    expect(codes(makeWorkflow([]))).toEqual(['no-steps']);
  });

  it('flags a missing start step', () => {
    expect(codes({ ...healthy, startStepId: 'gone' })).toContain('missing-start');
  });

  describe('dead ends', () => {
    it('flags a step with no rules and no default route as a dead end', () => {
      const wf = makeWorkflow([makeStep('a', { fields: [makeField('f')], defaultNext: go('b') }), makeStep('b', { fields: [makeField('g')] })]);
      const issues = validateWorkflow(wf);
      expect(issues.find((i) => i.code === 'dead-end')?.stepIds).toEqual(['b']);
      // "a" can only lead to the dead end, so nobody can finish from it either.
      expect(issues.find((i) => i.code === 'no-exit')?.stepIds).toEqual(['a']);
    });

    it('warns when rules exist but there is no fallback', () => {
      const wf = makeWorkflow([
        makeStep('a', { fields: [makeField('f', 'yesno')], rules: [makeRule('r', end(), [{ fieldId: 'f', operator: 'isTrue' }])] }),
      ]);
      const issue = validateWorkflow(wf).find((i) => i.code === 'possible-dead-end');
      expect(issue?.severity).toBe('warning');
    });

    it('flags routes to steps that do not exist', () => {
      const wf = makeWorkflow([
        makeStep('a', {
          fields: [makeField('f', 'yesno')],
          rules: [makeRule('r', go('ghost'), [{ fieldId: 'f', operator: 'isTrue' }])],
          defaultNext: go('phantom'),
        }),
      ]);
      const broken = validateWorkflow(wf).filter((i) => i.code === 'broken-link');
      expect(broken).toHaveLength(2);
      expect(broken.some((i) => i.ruleId === 'r')).toBe(true);
    });

    it('reports a broken link once, without cascading "nobody can finish" errors upstream', () => {
      // Mid-review, a step that isn't accepted yet looks exactly like a deleted one.
      const wf = makeWorkflow([
        makeStep('a', { fields: [makeField('f')], defaultNext: go('b') }),
        makeStep('b', { fields: [makeField('g')], defaultNext: go('not-accepted-yet') }),
      ]);
      expect(codes(wf)).toEqual(['broken-link']);
      expect(validateWorkflow(wf)[0].stepIds).toEqual(['b']);
    });
  });

  describe('unreachable steps', () => {
    it('flags steps nobody can reach from the start', () => {
      const wf = makeWorkflow([
        makeStep('a', { fields: [makeField('f')], defaultNext: end() }),
        makeStep('island', { fields: [makeField('g')], defaultNext: end() }),
      ]);
      const issue = validateWorkflow(wf).find((i) => i.code === 'unreachable');
      expect(issue?.stepIds).toEqual(['island']);
    });

    it('considers steps reachable through any branch', () => {
      expect([...reachableFrom(healthy, 'start')].sort()).toEqual(['big', 'finish', 'start']);
    });
  });

  describe('cycles', () => {
    it('detects a loop and reports it in path order', () => {
      const wf = makeWorkflow([
        makeStep('a', { fields: [makeField('f')], defaultNext: go('b') }),
        makeStep('b', { fields: [makeField('g', 'yesno')], rules: [makeRule('r', end(), [{ fieldId: 'g', operator: 'isTrue' }])], defaultNext: go('c') }),
        makeStep('c', { fields: [makeField('h')], defaultNext: go('a') }),
      ]);
      const cycle = validateWorkflow(wf).find((i) => i.code === 'cycle');
      expect(cycle?.severity).toBe('error');
      expect(cycle?.stepIds).toEqual(['a', 'b', 'c']);
      // b can still finish, so no "no-exit" errors here.
      expect(codes(wf)).not.toContain('no-exit');
    });

    it('detects a self-loop', () => {
      const wf = makeWorkflow([makeStep('a', { fields: [makeField('f')], defaultNext: go('a') })]);
      expect(findCycles(wf)).toEqual([['a']]);
      expect(validateWorkflow(wf).find((i) => i.code === 'cycle')?.message).toContain('loop back to itself');
    });

    it('reports each distinct loop once', () => {
      const wf = makeWorkflow([
        makeStep('a', { fields: [makeField('f', 'yesno')], rules: [makeRule('r', go('b'), [{ fieldId: 'f', operator: 'isTrue' }])], defaultNext: go('c') }),
        makeStep('b', { defaultNext: go('a') }),
        makeStep('c', { defaultNext: go('a') }),
      ]);
      expect(findCycles(wf)).toHaveLength(2);
    });

    it('flags loops with no way out as unable to finish', () => {
      const wf = makeWorkflow([makeStep('a', { fields: [makeField('f')], defaultNext: go('b') }), makeStep('b', { fields: [makeField('g')], defaultNext: go('a') })]);
      expect(codes(wf).filter((c) => c === 'no-exit')).toHaveLength(2);
    });
  });

  describe('conditions', () => {
    it('flags rules that check a deleted field', () => {
      const wf = makeWorkflow([
        makeStep('a', { fields: [makeField('f')], rules: [makeRule('r', end(), [{ fieldId: 'gone', operator: 'isNotEmpty' }])], defaultNext: end() }),
      ]);
      expect(codes(wf)).toContain('unknown-field');
    });

    it('warns when a rule checks a field that is only asked later', () => {
      const wf = makeWorkflow([
        makeStep('a', { fields: [makeField('f')], rules: [makeRule('r', go('b'), [{ fieldId: 'later', operator: 'isTrue' }])], defaultNext: go('b') }),
        makeStep('b', { fields: [makeField('later', 'yesno')], defaultNext: end() }),
      ]);
      const issue = validateWorkflow(wf).find((i) => i.code === 'field-not-yet-answered');
      expect(issue?.stepIds).toEqual(['a', 'b']);
    });

    it('flags operators that do not fit the field type and missing values', () => {
      const wf = makeWorkflow([
        makeStep('a', {
          fields: [makeField('yn', 'yesno'), makeField('n', 'number')],
          rules: [
            makeRule('r1', end(), [{ fieldId: 'yn', operator: 'gt', value: 3 }]),
            makeRule('r2', end(), [{ fieldId: 'n', operator: 'gte' }]),
          ],
          defaultNext: end(),
        }),
      ]);
      expect(codes(wf)).toEqual(expect.arrayContaining(['operator-mismatch', 'incomplete-condition']));
    });

    it('warns about rules with no conditions', () => {
      const wf = makeWorkflow([makeStep('a', { fields: [makeField('f')], rules: [makeRule('r', end(), [])], defaultNext: end() })]);
      expect(codes(wf)).toContain('empty-rule');
    });
  });

  it('flags duplicate ids, empty steps and option-less dropdowns', () => {
    const wf = makeWorkflow([
      makeStep('a', { fields: [makeField('dup'), makeField('pick', 'select')], defaultNext: go('b') }),
      makeStep('b', { fields: [makeField('dup')], defaultNext: go('c') }),
      makeStep('c', { defaultNext: end() }),
    ]);
    expect(codes(wf)).toEqual(expect.arrayContaining(['duplicate-field-id', 'select-without-options', 'empty-step']));
  });

  it('sorts errors before warnings before info and summarises counts', () => {
    const wf = makeWorkflow([
      makeStep('a', { defaultNext: go('b') }),
      makeStep('b', {}),
      makeStep('c', { fields: [makeField('x')], defaultNext: end() }),
    ]);
    const issues = validateWorkflow(wf);
    const order = issues.map((i) => i.severity);
    expect(order).toEqual([...order].sort((x, y) => ['error', 'warning', 'info'].indexOf(x) - ['error', 'warning', 'info'].indexOf(y)));
    const summary = summariseIssues(issues);
    expect(summary.error).toBeGreaterThan(0);
    expect(summary.warning).toBeGreaterThan(0);
    expect(summary.info).toBeGreaterThan(0);
  });
});
