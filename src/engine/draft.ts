import { SCHEMA_VERSION } from './types';
import type { BranchRule, Field, SourceDocument, Step, StepTarget, Workflow } from './types';
import { parseWorkflow } from './serialize';

/* ------------------------------------------------------------------------- */
/* Draft items: what an AI (or the demo provider) proposes                    */
/* ------------------------------------------------------------------------- */

interface DraftItemBase {
  id: string;
  /** Clause ids (from `splitIntoClauses`) this item is grounded in. */
  clauseIds: string[];
  /** 0..1 */
  confidence: number;
  /** Why the model proposed this, in one or two sentences. */
  rationale: string;
  /** Present when the model is unsure; explains *what* a human should check. */
  uncertainty?: string;
}

export interface DraftStepItem extends DraftItemBase {
  kind: 'step';
  step: Pick<Step, 'id' | 'title' | 'description' | 'defaultNext'>;
}

export interface DraftFieldItem extends DraftItemBase {
  kind: 'field';
  stepId: string;
  field: Field;
}

export interface DraftRuleItem extends DraftItemBase {
  kind: 'rule';
  stepId: string;
  rule: BranchRule;
}

export type DraftItem = DraftStepItem | DraftFieldItem | DraftRuleItem;

export interface WorkflowDraft {
  id: string;
  name: string;
  description?: string;
  document: SourceDocument;
  startStepId: string;
  items: DraftItem[];
  /** Shown in the UI so demo output is never mistaken for a live model. */
  providerLabel: string;
  isDemo: boolean;
}

/* ------------------------------------------------------------------------- */
/* Confidence                                                                 */
/* ------------------------------------------------------------------------- */

export type ConfidenceBand = 'high' | 'medium' | 'low';

export const CONFIDENCE_THRESHOLDS = { high: 0.85, medium: 0.6 } as const;

export function confidenceBand(score: number): ConfidenceBand {
  if (score >= CONFIDENCE_THRESHOLDS.high) return 'high';
  if (score >= CONFIDENCE_THRESHOLDS.medium) return 'medium';
  return 'low';
}

/** "Needs review" = the model flagged uncertainty, or confidence is low. */
export function needsReview(item: Pick<DraftItemBase, 'confidence' | 'uncertainty'>): boolean {
  return Boolean(item.uncertainty) || confidenceBand(item.confidence) === 'low';
}

/* ------------------------------------------------------------------------- */
/* Human review                                                               */
/* ------------------------------------------------------------------------- */

export type ReviewDecision =
  | { status: 'pending' }
  | { status: 'accepted' }
  | { status: 'edited'; item: DraftItem }
  | { status: 'rejected' };

export type Decisions = Record<string, ReviewDecision | undefined>;

export function decisionFor(decisions: Decisions, itemId: string): ReviewDecision {
  return decisions[itemId] ?? { status: 'pending' };
}

export interface ReviewProgress {
  total: number;
  pending: number;
  accepted: number;
  edited: number;
  rejected: number;
  needsReviewPending: number;
}

export function reviewProgress(draft: WorkflowDraft, decisions: Decisions): ReviewProgress {
  const progress: ReviewProgress = { total: draft.items.length, pending: 0, accepted: 0, edited: 0, rejected: 0, needsReviewPending: 0 };
  for (const item of draft.items) {
    const status = decisionFor(decisions, item.id).status;
    progress[status] += 1;
    if (status === 'pending' && needsReview(item)) progress.needsReviewPending += 1;
  }
  return progress;
}

/**
 * Bulk "accept the easy ones": only high-confidence items that the model did
 * not flag. Anything uncertain still needs an individual human decision.
 */
export function acceptAllConfident(draft: WorkflowDraft, decisions: Decisions): Decisions {
  const next: Decisions = { ...decisions };
  for (const item of draft.items) {
    const pending = decisionFor(decisions, item.id).status === 'pending';
    if (pending && !needsReview(item) && confidenceBand(item.confidence) === 'high') {
      next[item.id] = { status: 'accepted' };
    }
  }
  return next;
}

export interface SkippedItem {
  itemId: string;
  reason: string;
}

export interface AssembleResult {
  workflow: Workflow;
  /** Accepted items that couldn't be placed (e.g. a field whose step was rejected). */
  skipped: SkippedItem[];
  includedItemIds: string[];
}

/**
 * Builds a workflow from *only* the items a human accepted or edited.
 * Pending and rejected items never make it in. Validation of the result (dead
 * ends, broken links from rejected steps, …) is left to `validateWorkflow`, so
 * the builder can explain the consequences of each rejection.
 */
export function assembleWorkflow(draft: WorkflowDraft, decisions: Decisions): AssembleResult {
  const chosen: { item: DraftItem; review: 'accepted' | 'edited' }[] = [];
  for (const original of draft.items) {
    const decision = decisionFor(decisions, original.id);
    if (decision.status === 'accepted') chosen.push({ item: original, review: 'accepted' });
    if (decision.status === 'edited') chosen.push({ item: decision.item, review: 'edited' });
  }

  const steps: Step[] = [];
  const skipped: SkippedItem[] = [];
  const included: string[] = [];

  for (const { item, review } of chosen) {
    if (item.kind !== 'step') continue;
    steps.push({
      id: item.step.id,
      title: item.step.title,
      description: item.step.description,
      defaultNext: item.step.defaultNext,
      fields: [],
      rules: [],
      source: { clauseIds: item.clauseIds, confidence: item.confidence, review },
    });
    included.push(item.id);
  }

  for (const { item, review } of chosen) {
    if (item.kind === 'step') continue;
    const step = steps.find((s) => s.id === item.stepId);
    if (!step) {
      skipped.push({ itemId: item.id, reason: 'Its step wasn’t accepted, so there was nowhere to put it.' });
      continue;
    }
    const source = { clauseIds: item.clauseIds, confidence: item.confidence, review };
    if (item.kind === 'field') step.fields.push({ ...item.field, source });
    else step.rules.push({ ...item.rule, source });
    included.push(item.id);
  }

  const startStepId = steps.some((s) => s.id === draft.startStepId) ? draft.startStepId : steps[0]?.id ?? '';

  return {
    workflow: {
      schemaVersion: SCHEMA_VERSION,
      id: draft.id,
      name: draft.name,
      description: draft.description,
      startStepId,
      steps,
      sourceDocument: draft.document,
    },
    skipped,
    includedItemIds: included,
  };
}

/* ------------------------------------------------------------------------- */
/* Validating model output                                                    */
/* ------------------------------------------------------------------------- */

export interface ParsedDraftItems {
  items: DraftItem[];
  /** Human-readable notes about anything we dropped or adjusted. */
  warnings: string[];
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * Never trust model output blindly. Each item is structurally checked, clause
 * ids are verified against the real document, and confidence is clamped.
 * Items citing clauses that don't exist are dropped (an ungrounded item can't
 * be traced, so it can't be reviewed properly).
 */
export function parseDraftItems(raw: unknown, document: SourceDocument): ParsedDraftItems {
  const warnings: string[] = [];
  const items: DraftItem[] = [];
  const known = new Set(document.clauses.map((c) => c.id));
  if (!Array.isArray(raw)) return { items, warnings: ['The draft had no items list.'] };

  raw.forEach((entry, index) => {
    const where = `Item ${index + 1}`;
    if (!isObj(entry) || typeof entry.id !== 'string') {
      warnings.push(`${where} was malformed and skipped.`);
      return;
    }
    const clauseIds = Array.isArray(entry.clauseIds) ? entry.clauseIds.filter((c): c is string => typeof c === 'string') : [];
    const grounded = clauseIds.filter((c) => known.has(c));
    if (grounded.length === 0) {
      warnings.push(`${where} (“${entry.id}”) didn’t cite any real clause, so it was left out.`);
      return;
    }
    if (grounded.length < clauseIds.length) warnings.push(`${where} cited clauses that don’t exist; those citations were removed.`);
    const rawConfidence = typeof entry.confidence === 'number' ? entry.confidence : 0;
    const base = {
      id: entry.id,
      clauseIds: grounded,
      confidence: Math.min(1, Math.max(0, rawConfidence)),
      rationale: typeof entry.rationale === 'string' ? entry.rationale : '',
      uncertainty: typeof entry.uncertainty === 'string' && entry.uncertainty.trim() ? entry.uncertainty : undefined,
    };

    // Reuse the workflow schema reader to validate steps, fields and rules.
    const probe = (step: unknown) => parseWorkflow({ schemaVersion: SCHEMA_VERSION, id: 'probe', name: 'probe', startStepId: 'x', steps: [step] });

    if (entry.kind === 'step' && isObj(entry.step)) {
      const res = probe({ ...entry.step, fields: [], rules: [] });
      if (res.ok && res.value.steps[0]) {
        const s = res.value.steps[0];
        items.push({ ...base, kind: 'step', step: { id: s.id, title: s.title, description: s.description, defaultNext: s.defaultNext } });
        return;
      }
    } else if (entry.kind === 'field' && typeof entry.stepId === 'string') {
      const res = probe({ id: 'x', title: 'x', fields: [entry.field], rules: [], defaultNext: null });
      const field = res.ok ? res.value.steps[0]?.fields[0] : undefined;
      if (field) {
        items.push({ ...base, kind: 'field', stepId: entry.stepId, field });
        return;
      }
    } else if (entry.kind === 'rule' && typeof entry.stepId === 'string') {
      const res = probe({ id: 'x', title: 'x', fields: [], rules: [entry.rule], defaultNext: null });
      const rule = res.ok ? res.value.steps[0]?.rules[0] : undefined;
      if (rule) {
        items.push({ ...base, kind: 'rule', stepId: entry.stepId, rule });
        return;
      }
    }
    warnings.push(`${where} (“${entry.id}”) didn’t match the expected shape and was skipped.`);
  });

  return { items, warnings };
}

/** Short title for any draft item, used in lists and announcements. */
export function draftItemTitle(item: DraftItem): string {
  if (item.kind === 'step') return item.step.title;
  if (item.kind === 'field') return item.field.label;
  return item.rule.label ?? 'Branch rule';
}

export function describeTarget(target: StepTarget | null, titleFor: (stepId: string) => string): string {
  if (!target) return 'nowhere (no default route)';
  if (target.kind === 'end') return target.outcome ? `finish: “${target.outcome}”` : 'finish';
  return titleFor(target.stepId);
}
