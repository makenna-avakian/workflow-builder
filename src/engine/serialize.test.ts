import { describe, expect, it } from 'vitest';
import { parseWorkflow, parseWorkflowJson, serializeWorkflow } from './serialize';
import { clearWorkflow, loadWorkflow, saveWorkflow, STORAGE_KEY } from './storage';
import type { KeyValueStorage } from './storage';
import { end, go, makeField, makeRule, makeStep, makeWorkflow } from './testUtils';

const workflow = {
  ...makeWorkflow([
    makeStep('a', {
      description: 'First',
      fields: [makeField('n', 'number', { min: 0, required: true }), makeField('s', 'select', { options: [{ value: 'x', label: 'X' }] })],
      rules: [makeRule('r', go('b'), [{ fieldId: 'n', operator: 'gte', value: 5 }])],
      defaultNext: end('Bye'),
      source: { clauseIds: ['s1'], confidence: 0.9, review: 'accepted' as const },
    }),
    makeStep('b', { defaultNext: null }),
  ]),
  sourceDocument: { id: 'doc', title: 'Doc', clauses: [{ id: 's1', label: '§ 1', text: 'Hello', start: 0, end: 5 }] },
};

describe('serialize / parse', () => {
  it('round-trips a workflow through JSON', () => {
    const parsed = parseWorkflowJson(serializeWorkflow(workflow));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(parsed.value).toEqual(workflow);
  });

  it('explains invalid JSON', () => {
    const parsed = parseWorkflowJson('{ nope');
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) expect(parsed.errors[0]).toMatch(/valid JSON/);
  });

  it('rejects unknown schema versions', () => {
    const parsed = parseWorkflow({ ...workflow, schemaVersion: 99 });
    expect(parsed.ok).toBe(false);
  });

  it('collects path-specific errors for bad steps', () => {
    const bad = { ...workflow, steps: [{ id: 'a', title: 'A', fields: [{ id: 'f', label: 'F', type: 'colour' }], rules: [], defaultNext: null }] };
    const parsed = parseWorkflow(bad);
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) expect(parsed.errors[0]).toContain('steps[0].fields[0]');
  });

  it('rejects unknown operators and malformed routes', () => {
    const bad = {
      ...workflow,
      steps: [
        {
          id: 'a',
          title: 'A',
          fields: [],
          rules: [{ id: 'r', when: { match: 'all', conditions: [{ id: 'c', fieldId: 'f', operator: 'resembles' }] }, goTo: { kind: 'teleport' } }],
          defaultNext: null,
        },
      ],
    };
    const parsed = parseWorkflow(bad);
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) expect(parsed.errors.length).toBe(2);
  });
});

function memoryStorage(): KeyValueStorage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
}

describe('storage', () => {
  it('saves and loads', () => {
    const storage = memoryStorage();
    expect(saveWorkflow(storage, workflow)).toEqual({ ok: true });
    expect(loadWorkflow(storage)).toEqual({ status: 'loaded', workflow });
    expect(clearWorkflow(storage)).toEqual({ ok: true });
    expect(loadWorkflow(storage)).toEqual({ status: 'empty' });
  });

  it('survives storage that throws (quota, private mode)', () => {
    const angry: KeyValueStorage = {
      getItem: () => {
        throw new Error('SecurityError');
      },
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
      removeItem: () => {
        throw new Error('nope');
      },
    };
    expect(loadWorkflow(angry)).toEqual({ status: 'error', message: 'SecurityError' });
    expect(saveWorkflow(angry, workflow)).toEqual({ ok: false, message: 'QuotaExceededError' });
    expect(clearWorkflow(angry).ok).toBe(false);
  });

  it('reports corrupt saved data instead of crashing', () => {
    const storage = memoryStorage();
    storage.data.set(STORAGE_KEY, '{"schemaVersion":1');
    expect(loadWorkflow(storage).status).toBe('error');
  });

  it('handles missing storage', () => {
    expect(loadWorkflow(null)).toEqual({ status: 'empty' });
    expect(saveWorkflow(null, workflow).ok).toBe(false);
  });
});
