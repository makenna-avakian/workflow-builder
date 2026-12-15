import { describe, expect, it } from 'vitest';
import {
  acceptAllConfident,
  assembleWorkflow,
  confidenceBand,
  needsReview,
  parseDraftItems,
  reviewProgress,
} from './draft';
import type { Decisions, DraftItem, WorkflowDraft } from './draft';
import { validateWorkflow } from './validate';
import type { SourceDocument } from './types';

const document: SourceDocument = {
  id: 'doc',
  title: 'Doc',
  clauses: [
    { id: 's1', label: '§ 1', text: 'One', start: 0, end: 3 },
    { id: 's2', label: '§ 2', text: 'Two', start: 4, end: 7 },
  ],
};

const items: DraftItem[] = [
  { kind: 'step', id: 'i-a', step: { id: 'a', title: 'A', defaultNext: { kind: 'step', stepId: 'b' } }, clauseIds: ['s1'], confidence: 0.95, rationale: '' },
  { kind: 'field', id: 'i-f', stepId: 'a', field: { id: 'f', label: 'F', type: 'number' }, clauseIds: ['s1'], confidence: 0.9, rationale: '' },
  {
    kind: 'rule',
    id: 'i-r',
    stepId: 'a',
    rule: { id: 'r', when: { match: 'all', conditions: [{ id: 'c', fieldId: 'f', operator: 'gte', value: 5 }] }, goTo: { kind: 'end' } },
    clauseIds: ['s2'],
    confidence: 0.7,
    rationale: '',
  },
  { kind: 'step', id: 'i-b', step: { id: 'b', title: 'B', defaultNext: { kind: 'end' } }, clauseIds: ['s2'], confidence: 0.5, rationale: '', uncertainty: 'Hmm' },
  { kind: 'field', id: 'i-g', stepId: 'b', field: { id: 'g', label: 'G', type: 'text' }, clauseIds: ['s2'], confidence: 0.9, rationale: '' },
];

const draft: WorkflowDraft = { id: 'd', name: 'Draft', document, startStepId: 'a', items, providerLabel: 'test', isDemo: true };

describe('confidence', () => {
  it('bands scores', () => {
    expect(confidenceBand(0.85)).toBe('high');
    expect(confidenceBand(0.84)).toBe('medium');
    expect(confidenceBand(0.6)).toBe('medium');
    expect(confidenceBand(0.59)).toBe('low');
  });

  it('marks low confidence or flagged uncertainty as needing review', () => {
    expect(needsReview({ confidence: 0.95, uncertainty: 'Ambiguous term' })).toBe(true);
    expect(needsReview({ confidence: 0.4 })).toBe(true);
    expect(needsReview({ confidence: 0.7 })).toBe(false);
  });
});

describe('human review', () => {
  it('includes nothing until a human decides', () => {
    const { workflow, includedItemIds } = assembleWorkflow(draft, {});
    expect(workflow.steps).toEqual([]);
    expect(includedItemIds).toEqual([]);
  });

  it('builds a workflow from accepted and edited items only, keeping provenance', () => {
    const decisions: Decisions = {
      'i-a': { status: 'accepted' },
      'i-f': { status: 'edited', item: { ...(items[1] as Extract<DraftItem, { kind: 'field' }>), field: { id: 'f', label: 'Edited F', type: 'number' } } },
      'i-r': { status: 'rejected' },
      'i-b': { status: 'accepted' },
    };
    const { workflow, includedItemIds } = assembleWorkflow(draft, decisions);
    expect(workflow.steps.map((s) => s.id)).toEqual(['a', 'b']);
    expect(workflow.steps[0].fields[0]).toMatchObject({ label: 'Edited F', source: { clauseIds: ['s1'], review: 'edited' } });
    expect(workflow.steps[0].rules).toEqual([]);
    expect(workflow.steps[1].fields).toEqual([]); // i-g still pending
    expect(includedItemIds.sort()).toEqual(['i-a', 'i-b', 'i-f']);
    expect(workflow.sourceDocument).toBe(document);
  });

  it('skips children of rejected steps and surfaces the broken route via validation', () => {
    const decisions: Decisions = { 'i-a': { status: 'accepted' }, 'i-b': { status: 'rejected' }, 'i-g': { status: 'accepted' } };
    const { workflow, skipped } = assembleWorkflow(draft, decisions);
    expect(skipped).toEqual([{ itemId: 'i-g', reason: expect.stringContaining('step wasn’t accepted') }]);
    expect(validateWorkflow(workflow).some((i) => i.code === 'broken-link')).toBe(true);
  });

  it('falls back to the first accepted step if the drafted start was rejected', () => {
    const { workflow } = assembleWorkflow(draft, { 'i-a': { status: 'rejected' }, 'i-b': { status: 'accepted' } });
    expect(workflow.startStepId).toBe('b');
  });

  it('bulk-accepts only confident, unflagged, pending items', () => {
    const next = acceptAllConfident(draft, { 'i-g': { status: 'rejected' } });
    expect(next['i-a']).toEqual({ status: 'accepted' });
    expect(next['i-f']).toEqual({ status: 'accepted' });
    expect(next['i-r']).toBeUndefined(); // medium confidence
    expect(next['i-b']).toBeUndefined(); // flagged
    expect(next['i-g']).toEqual({ status: 'rejected' }); // untouched
  });

  it('tracks progress', () => {
    const progress = reviewProgress(draft, { 'i-a': { status: 'accepted' }, 'i-r': { status: 'rejected' } });
    expect(progress).toEqual({ total: 5, pending: 3, accepted: 1, edited: 0, rejected: 1, needsReviewPending: 1 });
  });
});

describe('parseDraftItems (model output guardrails)', () => {
  it('accepts well-formed items and clamps confidence', () => {
    const { items: parsed, warnings } = parseDraftItems(
      [{ kind: 'step', id: 'x', step: { id: 'a', title: 'A', defaultNext: null }, clauseIds: ['s1'], confidence: 1.4, rationale: 'r' }],
      document,
    );
    expect(warnings).toEqual([]);
    expect(parsed[0]).toMatchObject({ kind: 'step', confidence: 1, step: { id: 'a', title: 'A', defaultNext: null } });
  });

  it('drops items that cite no real clause (no traceability, no entry)', () => {
    const { items: parsed, warnings } = parseDraftItems(
      [{ kind: 'field', id: 'x', stepId: 'a', field: { id: 'f', label: 'F', type: 'text' }, clauseIds: ['s99'], confidence: 0.9 }],
      document,
    );
    expect(parsed).toEqual([]);
    expect(warnings[0]).toMatch(/didn’t cite any real clause/);
  });

  it('strips invented citations but keeps grounded ones', () => {
    const { items: parsed, warnings } = parseDraftItems(
      [{ kind: 'field', id: 'x', stepId: 'a', field: { id: 'f', label: 'F', type: 'text' }, clauseIds: ['s1', 's42'], confidence: 0.9 }],
      document,
    );
    expect(parsed[0].clauseIds).toEqual(['s1']);
    expect(warnings).toHaveLength(1);
  });

  it('skips malformed shapes', () => {
    const { items: parsed, warnings } = parseDraftItems(
      [null, { id: 'y', kind: 'rule', stepId: 'a', rule: { id: 'r' }, clauseIds: ['s1'], confidence: 0.5 }, { kind: 'field', id: 'z', stepId: 'a', field: { id: 'f', label: 'F', type: 'hologram' }, clauseIds: ['s1'] }],
      document,
    );
    expect(parsed).toEqual([]);
    expect(warnings).toHaveLength(3);
  });

  it('handles a missing items array', () => {
    expect(parseDraftItems(undefined, document).warnings).toHaveLength(1);
  });
});
