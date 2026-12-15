import { describe, expect, it } from 'vitest';
import { assembleWorkflow, simulate, validateWorkflow } from '../engine';
import type { Decisions } from '../engine';
import { findSampleByText, SAMPLE_REGULATIONS, sampleDocument, starterWorkflow } from './index';

describe('starter workflow', () => {
  it('is free of validation errors and warnings', () => {
    expect(validateWorkflow(starterWorkflow).filter((i) => i.severity !== 'info')).toEqual([]);
  });

  it('shows the accessibility step only for 50+ employees', () => {
    const small = simulate(starterWorkflow, { alcohol: false, employees: 12, 'sidewalk-width': 8 });
    const big = simulate(starterWorkflow, { alcohol: true, employees: 55, 'sidewalk-width': 8 });
    expect(small.path).toEqual(['cafe', 'layout']);
    expect(big.path).toEqual(['cafe', 'liquor', 'access', 'layout']);
  });
});

describe.each(SAMPLE_REGULATIONS)('sample: $title', (sample) => {
  const document = sampleDocument(sample);
  const clauseIds = new Set(document.clauses.map((c) => c.id));

  it('cites only clauses that exist in the source text', () => {
    for (const item of sample.items) {
      expect(item.clauseIds.length).toBeGreaterThan(0);
      for (const id of item.clauseIds) expect(clauseIds.has(id), `${item.id} cites ${id}`).toBe(true);
    }
  });

  it('has unique item ids', () => {
    const ids = sample.items.map((i) => i.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('includes at least one item that needs review', () => {
    expect(sample.items.some((i) => i.uncertainty)).toBe(true);
  });

  it('is recognised when pasted with different whitespace', () => {
    expect(findSampleByText(`  ${sample.text.replace(/\n/g, '\n\n')}  `)?.id).toBe(sample.id);
  });

  it('assembles into a workflow with no errors when everything is accepted', () => {
    const decisions: Decisions = Object.fromEntries(sample.items.map((i) => [i.id, { status: 'accepted' as const }]));
    const { workflow, skipped } = assembleWorkflow(
      { id: 'd', name: sample.workflowName, document, startStepId: sample.startStepId, items: sample.items, providerLabel: 't', isDemo: true },
      decisions,
    );
    expect(skipped).toEqual([]);
    const errors = validateWorkflow(workflow).filter((i) => i.severity === 'error');
    expect(errors).toEqual([]);
  });
});
