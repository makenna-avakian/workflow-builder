import { describe, expect, it } from 'vitest';
import { describeGroup, evaluateCondition, evaluateGroup, indexFields, OPERATORS_BY_TYPE } from './conditions';
import type { Condition } from './types';
import { makeField, makeStep, makeWorkflow } from './testUtils';

const cond = (fieldId: string, operator: Condition['operator'], value?: Condition['value']): Condition => ({
  id: 'c',
  fieldId,
  operator,
  value,
});

describe('evaluateCondition', () => {
  it('compares numbers, including numeric strings from inputs', () => {
    expect(evaluateCondition(cond('n', 'gte', 50), { n: 50 })).toBe(true);
    expect(evaluateCondition(cond('n', 'gte', 50), { n: 49 })).toBe(false);
    expect(evaluateCondition(cond('n', 'gt', '50'), { n: '51' })).toBe(true);
    expect(evaluateCondition(cond('n', 'lt', 4), { n: 3.5 })).toBe(true);
    expect(evaluateCondition(cond('n', 'lte', 4), { n: 4 })).toBe(true);
    expect(evaluateCondition(cond('n', 'equals', 4), { n: '4' })).toBe(true);
  });

  it('treats non-numeric input as not matching numeric comparisons', () => {
    expect(evaluateCondition(cond('n', 'gt', 1), { n: 'lots' })).toBe(false);
  });

  it('never opens a branch on a blank answer (except isEmpty)', () => {
    for (const operator of ['equals', 'notEquals', 'gt', 'lt', 'contains', 'before', 'after', 'isTrue', 'isFalse'] as const) {
      expect(evaluateCondition(cond('x', operator, 1), {})).toBe(false);
      expect(evaluateCondition(cond('x', operator, 1), { x: '  ' })).toBe(false);
    }
    expect(evaluateCondition(cond('x', 'isEmpty'), {})).toBe(true);
    expect(evaluateCondition(cond('x', 'isEmpty'), { x: null })).toBe(true);
    expect(evaluateCondition(cond('x', 'isNotEmpty'), { x: 'hi' })).toBe(true);
  });

  it('compares text case-insensitively and trims', () => {
    expect(evaluateCondition(cond('t', 'equals', 'Grocery'), { t: ' grocery ' })).toBe(true);
    expect(evaluateCondition(cond('t', 'notEquals', 'grocery'), { t: 'office' })).toBe(true);
    expect(evaluateCondition(cond('t', 'contains', 'CAFE'), { t: 'Sunny Cafe Co' })).toBe(true);
  });

  it('handles yes/no answers', () => {
    expect(evaluateCondition(cond('b', 'isTrue'), { b: true })).toBe(true);
    expect(evaluateCondition(cond('b', 'isTrue'), { b: false })).toBe(false);
    expect(evaluateCondition(cond('b', 'isFalse'), { b: false })).toBe(true);
  });

  it('compares ISO dates chronologically and ignores malformed ones', () => {
    expect(evaluateCondition(cond('d', 'before', '2026-03-01'), { d: '2026-02-28' })).toBe(true);
    expect(evaluateCondition(cond('d', 'after', '2026-03-01'), { d: '2026-02-28' })).toBe(false);
    expect(evaluateCondition(cond('d', 'after', '2026-03-01'), { d: 'March 2' })).toBe(false);
  });

  it('fails a comparison with no value configured yet', () => {
    expect(evaluateCondition(cond('t', 'equals'), { t: 'x' })).toBe(false);
  });
});

describe('evaluateGroup', () => {
  const answers = { a: 10, b: 'x' };
  it('ANDs with match=all and ORs with match=any', () => {
    const conditions = [cond('a', 'gt', 5), cond('b', 'equals', 'y')];
    expect(evaluateGroup({ match: 'all', conditions }, answers)).toBe(false);
    expect(evaluateGroup({ match: 'any', conditions }, answers)).toBe(true);
  });

  it('treats an empty group as always matching', () => {
    expect(evaluateGroup({ match: 'all', conditions: [] }, {})).toBe(true);
    expect(evaluateGroup({ match: 'any', conditions: [] }, {})).toBe(true);
  });
});

describe('describeGroup', () => {
  it('renders plain English, using select option labels', () => {
    const wf = makeWorkflow([
      makeStep('s', {
        fields: [
          makeField('emp', 'number', { label: 'Employees' }),
          makeField('kind', 'select', { label: 'Kind', options: [{ value: 'g', label: 'Grocery' }] }),
        ],
      }),
    ]);
    const text = describeGroup({ match: 'all', conditions: [cond('emp', 'gte', 50), cond('kind', 'equals', 'g')] }, indexFields(wf));
    expect(text).toBe('“Employees” is at least 50 and “Kind” is “Grocery”');
  });
});

describe('OPERATORS_BY_TYPE', () => {
  it('gives every field type at least one operator', () => {
    for (const ops of Object.values(OPERATORS_BY_TYPE)) expect(ops.length).toBeGreaterThan(0);
  });
});
