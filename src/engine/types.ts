/**
 * Branchling workflow schema (v1).
 *
 * A workflow is a directed graph of steps. Each step asks some fields, then
 * decides where to go next: the first branch rule whose conditions match wins,
 * otherwise the step's default route is taken. A route either points at another
 * step or ends the workflow with an outcome message.
 *
 * Everything here is plain, JSON-serialisable data so a workflow can be
 * exported, imported and persisted without any custom encoding.
 */

export const SCHEMA_VERSION = 1 as const;

export type FieldType = 'text' | 'number' | 'select' | 'yesno' | 'date';

export interface SelectOption {
  value: string;
  label: string;
}

/** Where an item came from, when it was drafted from a source document. */
export interface Provenance {
  /** Clause ids within the workflow's `sourceDocument`. */
  clauseIds: string[];
  /** Model confidence, 0..1, at the time the item was drafted. */
  confidence?: number;
  /** How a human handled the drafted item before it entered the workflow. */
  review?: 'accepted' | 'edited';
}

export interface Field {
  id: string;
  label: string;
  type: FieldType;
  required?: boolean;
  helpText?: string;
  /** Only for `select` fields. */
  options?: SelectOption[];
  /** Only for `number` fields. */
  min?: number;
  max?: number;
  source?: Provenance;
}

export type Operator =
  | 'equals'
  | 'notEquals'
  | 'contains'
  | 'gt'
  | 'gte'
  | 'lt'
  | 'lte'
  | 'before'
  | 'after'
  | 'isTrue'
  | 'isFalse'
  | 'isEmpty'
  | 'isNotEmpty';

export type ConditionValue = string | number | boolean;

export interface Condition {
  id: string;
  fieldId: string;
  operator: Operator;
  value?: ConditionValue;
}

export interface ConditionGroup {
  /** `all` = AND, `any` = OR. An empty group always matches. */
  match: 'all' | 'any';
  conditions: Condition[];
}

export type StepTarget =
  | { kind: 'step'; stepId: string }
  | { kind: 'end'; outcome?: string };

export interface BranchRule {
  id: string;
  /** Optional human label, e.g. "Large employers". */
  label?: string;
  when: ConditionGroup;
  goTo: StepTarget;
  source?: Provenance;
}

export interface Step {
  id: string;
  title: string;
  description?: string;
  fields: Field[];
  /** Evaluated in order; the first match wins. */
  rules: BranchRule[];
  /** Taken when no rule matches. `null` means "no fallback" (a potential dead end). */
  defaultNext: StepTarget | null;
  source?: Provenance;
}

export interface Clause {
  /** Stable id derived from the clause label, e.g. `s4b` for "§ 4(b)". */
  id: string;
  /** Human label, e.g. "§ 4(b)". */
  label: string;
  text: string;
  /** Character offsets into the original document text. */
  start: number;
  end: number;
}

export interface SourceDocument {
  id: string;
  title: string;
  jurisdiction?: string;
  clauses: Clause[];
}

export interface Workflow {
  schemaVersion: typeof SCHEMA_VERSION;
  id: string;
  name: string;
  description?: string;
  startStepId: string;
  steps: Step[];
  sourceDocument?: SourceDocument;
}

export type AnswerValue = string | number | boolean | null;
export type Answers = Record<string, AnswerValue | undefined>;
