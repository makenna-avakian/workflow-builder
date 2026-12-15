import type {
  BranchRule,
  Clause,
  Condition,
  ConditionGroup,
  Field,
  FieldType,
  Operator,
  Provenance,
  SelectOption,
  SourceDocument,
  Step,
  StepTarget,
  Workflow,
} from './types';
import { SCHEMA_VERSION } from './types';

export type ParseResult<T> = { ok: true; value: T } | { ok: false; errors: string[] };

const FIELD_TYPES: readonly FieldType[] = ['text', 'number', 'select', 'yesno', 'date'];
const OPERATORS: readonly Operator[] = [
  'equals', 'notEquals', 'contains', 'gt', 'gte', 'lt', 'lte', 'before', 'after', 'isTrue', 'isFalse', 'isEmpty', 'isNotEmpty',
];

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === 'string';
const optStr = (v: unknown): string | undefined => (isStr(v) ? v : undefined);
const optNum = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);

/**
 * A small hand-written schema checker. It collects readable errors with JSON
 * paths instead of throwing, so the import dialog can show what's wrong.
 */
class Reader {
  errors: string[] = [];
  fail(path: string, message: string): undefined {
    this.errors.push(`${path}: ${message}`);
    return undefined;
  }

  provenance(v: unknown, path: string): Provenance | undefined {
    if (v === undefined) return undefined;
    if (!isObj(v) || !Array.isArray(v.clauseIds) || !v.clauseIds.every(isStr)) {
      return this.fail(path, 'source must have a clauseIds string array');
    }
    const review = v.review === 'accepted' || v.review === 'edited' ? v.review : undefined;
    return { clauseIds: v.clauseIds as string[], confidence: optNum(v.confidence), review };
  }

  target(v: unknown, path: string): StepTarget | undefined {
    if (!isObj(v)) return this.fail(path, 'expected a route object');
    if (v.kind === 'end') return { kind: 'end', outcome: optStr(v.outcome) };
    if (v.kind === 'step' && isStr(v.stepId)) return { kind: 'step', stepId: v.stepId };
    return this.fail(path, 'route must be {kind:"step", stepId} or {kind:"end"}');
  }

  condition(v: unknown, path: string): Condition | undefined {
    if (!isObj(v)) return this.fail(path, 'expected a condition object');
    if (!isStr(v.id) || !isStr(v.fieldId)) return this.fail(path, 'condition needs id and fieldId');
    if (!OPERATORS.includes(v.operator as Operator)) return this.fail(path, `unknown operator “${String(v.operator)}”`);
    const value = v.value;
    if (value !== undefined && !['string', 'number', 'boolean'].includes(typeof value)) {
      return this.fail(path, 'condition value must be a string, number or boolean');
    }
    return { id: v.id, fieldId: v.fieldId, operator: v.operator as Operator, value: value as Condition['value'] };
  }

  group(v: unknown, path: string): ConditionGroup | undefined {
    if (!isObj(v) || (v.match !== 'all' && v.match !== 'any') || !Array.isArray(v.conditions)) {
      return this.fail(path, 'expected {match:"all"|"any", conditions:[]}');
    }
    const conditions = v.conditions
      .map((c, i) => this.condition(c, `${path}.conditions[${i}]`))
      .filter((c): c is Condition => c !== undefined);
    return { match: v.match, conditions };
  }

  rule(v: unknown, path: string): BranchRule | undefined {
    if (!isObj(v) || !isStr(v.id)) return this.fail(path, 'rule needs an id');
    const when = this.group(v.when, `${path}.when`);
    const goTo = this.target(v.goTo, `${path}.goTo`);
    if (!when || !goTo) return undefined;
    return { id: v.id, label: optStr(v.label), when, goTo, source: this.provenance(v.source, `${path}.source`) };
  }

  field(v: unknown, path: string): Field | undefined {
    if (!isObj(v) || !isStr(v.id) || !isStr(v.label)) return this.fail(path, 'field needs id and label');
    if (!FIELD_TYPES.includes(v.type as FieldType)) return this.fail(path, `unknown field type “${String(v.type)}”`);
    let options: SelectOption[] | undefined;
    if (v.options !== undefined) {
      if (!Array.isArray(v.options) || !v.options.every((o) => isObj(o) && isStr(o.value) && isStr(o.label))) {
        return this.fail(path, 'options must be [{value, label}]');
      }
      options = (v.options as Obj[]).map((o) => ({ value: o.value as string, label: o.label as string }));
    }
    return {
      id: v.id,
      label: v.label,
      type: v.type as FieldType,
      required: v.required === true ? true : undefined,
      helpText: optStr(v.helpText),
      options,
      min: optNum(v.min),
      max: optNum(v.max),
      source: this.provenance(v.source, `${path}.source`),
    };
  }

  step(v: unknown, path: string): Step | undefined {
    if (!isObj(v) || !isStr(v.id) || !isStr(v.title)) return this.fail(path, 'step needs id and title');
    if (!Array.isArray(v.fields) || !Array.isArray(v.rules)) return this.fail(path, 'step needs fields and rules arrays');
    const defaultNext = v.defaultNext === null || v.defaultNext === undefined ? null : this.target(v.defaultNext, `${path}.defaultNext`) ?? null;
    return {
      id: v.id,
      title: v.title,
      description: optStr(v.description),
      fields: v.fields.map((f, i) => this.field(f, `${path}.fields[${i}]`)).filter((f): f is Field => f !== undefined),
      rules: v.rules.map((r, i) => this.rule(r, `${path}.rules[${i}]`)).filter((r): r is BranchRule => r !== undefined),
      defaultNext,
      source: this.provenance(v.source, `${path}.source`),
    };
  }

  document(v: unknown, path: string): SourceDocument | undefined {
    if (v === undefined) return undefined;
    if (!isObj(v) || !isStr(v.id) || !isStr(v.title) || !Array.isArray(v.clauses)) {
      return this.fail(path, 'sourceDocument needs id, title and clauses');
    }
    const clauses: Clause[] = [];
    v.clauses.forEach((c, i) => {
      if (isObj(c) && isStr(c.id) && isStr(c.label) && isStr(c.text)) {
        clauses.push({ id: c.id, label: c.label, text: c.text, start: optNum(c.start) ?? 0, end: optNum(c.end) ?? 0 });
      } else {
        this.fail(`${path}.clauses[${i}]`, 'clause needs id, label and text');
      }
    });
    return { id: v.id, title: v.title, jurisdiction: optStr(v.jurisdiction), clauses };
  }
}

export function parseWorkflow(input: unknown): ParseResult<Workflow> {
  const r = new Reader();
  if (!isObj(input)) return { ok: false, errors: ['The file isn’t a workflow object.'] };
  if (input.schemaVersion !== SCHEMA_VERSION) {
    return { ok: false, errors: [`Unsupported schemaVersion ${String(input.schemaVersion)} (expected ${SCHEMA_VERSION}).`] };
  }
  if (!isStr(input.id) || !isStr(input.name) || !isStr(input.startStepId) || !Array.isArray(input.steps)) {
    return { ok: false, errors: ['A workflow needs id, name, startStepId and steps.'] };
  }
  const steps = input.steps.map((s, i) => r.step(s, `steps[${i}]`)).filter((s): s is Step => s !== undefined);
  const sourceDocument = r.document(input.sourceDocument, 'sourceDocument');
  if (r.errors.length > 0) return { ok: false, errors: r.errors };
  return {
    ok: true,
    value: {
      schemaVersion: SCHEMA_VERSION,
      id: input.id,
      name: input.name,
      description: optStr(input.description),
      startStepId: input.startStepId,
      steps,
      sourceDocument,
    },
  };
}

export function parseWorkflowJson(text: string): ParseResult<Workflow> {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (error) {
    return { ok: false, errors: [`That file isn’t valid JSON (${error instanceof Error ? error.message : 'parse error'}).`] };
  }
  return parseWorkflow(data);
}

export function serializeWorkflow(workflow: Workflow): string {
  return JSON.stringify(workflow, null, 2);
}
