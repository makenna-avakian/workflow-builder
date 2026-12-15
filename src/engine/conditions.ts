import type {
  AnswerValue,
  Answers,
  Condition,
  ConditionGroup,
  ConditionValue,
  Field,
  FieldType,
  Operator,
  Workflow,
} from './types';

/** Which operators make sense for each field type, in menu order. */
export const OPERATORS_BY_TYPE: Record<FieldType, Operator[]> = {
  text: ['equals', 'notEquals', 'contains', 'isEmpty', 'isNotEmpty'],
  number: ['equals', 'notEquals', 'gt', 'gte', 'lt', 'lte', 'isEmpty', 'isNotEmpty'],
  select: ['equals', 'notEquals', 'isEmpty', 'isNotEmpty'],
  yesno: ['isTrue', 'isFalse', 'isEmpty'],
  date: ['equals', 'before', 'after', 'isEmpty', 'isNotEmpty'],
};

export const OPERATOR_LABELS: Record<Operator, string> = {
  equals: 'is',
  notEquals: 'is not',
  contains: 'contains',
  gt: 'is more than',
  gte: 'is at least',
  lt: 'is less than',
  lte: 'is at most',
  before: 'is before',
  after: 'is after',
  isTrue: 'is yes',
  isFalse: 'is no',
  isEmpty: 'is blank',
  isNotEmpty: 'is filled in',
};

const VALUELESS: ReadonlySet<Operator> = new Set(['isTrue', 'isFalse', 'isEmpty', 'isNotEmpty']);

export function operatorNeedsValue(operator: Operator): boolean {
  return !VALUELESS.has(operator);
}

export function isEmptyAnswer(value: AnswerValue | undefined): boolean {
  return value === undefined || value === null || (typeof value === 'string' && value.trim() === '');
}

function toNumber(value: AnswerValue | ConditionValue | undefined): number {
  if (typeof value === 'number') return value;
  if (typeof value === 'string' && value.trim() !== '') return Number(value);
  return Number.NaN;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function toIsoDate(value: AnswerValue | ConditionValue | undefined): string | null {
  return typeof value === 'string' && ISO_DATE.test(value) ? value : null;
}

function normaliseText(value: AnswerValue | ConditionValue | undefined): string {
  return String(value ?? '').trim().toLowerCase();
}

/**
 * Evaluates one condition against the answers so far.
 *
 * Semantics worth knowing:
 * - A blank answer fails every comparison except `isEmpty` (and `notEquals`
 *   also fails), so an unanswered question never accidentally opens a branch.
 * - Text comparisons ignore case and surrounding whitespace.
 * - Dates are ISO `YYYY-MM-DD` strings and compare chronologically.
 */
export function evaluateCondition(condition: Condition, answers: Answers): boolean {
  const answer = answers[condition.fieldId];
  const { operator, value } = condition;

  if (operator === 'isEmpty') return isEmptyAnswer(answer);
  if (operator === 'isNotEmpty') return !isEmptyAnswer(answer);
  if (isEmptyAnswer(answer)) return false;

  switch (operator) {
    case 'isTrue':
      return answer === true;
    case 'isFalse':
      return answer === false;
    case 'equals':
    case 'notEquals': {
      if (value === undefined) return false;
      let same: boolean;
      if (typeof answer === 'number' || typeof value === 'number') {
        same = toNumber(answer) === toNumber(value);
      } else if (typeof answer === 'boolean' || typeof value === 'boolean') {
        same = String(answer) === String(value);
      } else {
        same = normaliseText(answer) === normaliseText(value);
      }
      return operator === 'equals' ? same : !same;
    }
    case 'contains':
      return value !== undefined && normaliseText(answer).includes(normaliseText(value));
    case 'gt':
    case 'gte':
    case 'lt':
    case 'lte': {
      const a = toNumber(answer);
      const b = toNumber(value);
      if (Number.isNaN(a) || Number.isNaN(b)) return false;
      if (operator === 'gt') return a > b;
      if (operator === 'gte') return a >= b;
      if (operator === 'lt') return a < b;
      return a <= b;
    }
    case 'before':
    case 'after': {
      const a = toIsoDate(answer);
      const b = toIsoDate(value);
      if (!a || !b) return false;
      return operator === 'before' ? a < b : a > b;
    }
    default:
      return false;
  }
}

export function evaluateGroup(group: ConditionGroup, answers: Answers): boolean {
  if (group.conditions.length === 0) return true;
  return group.match === 'all'
    ? group.conditions.every((c) => evaluateCondition(c, answers))
    : group.conditions.some((c) => evaluateCondition(c, answers));
}

/** Map of every field in the workflow by id. */
export function indexFields(workflow: Workflow): Map<string, { field: Field; stepId: string }> {
  const map = new Map<string, { field: Field; stepId: string }>();
  for (const step of workflow.steps) {
    for (const field of step.fields) map.set(field.id, { field, stepId: step.id });
  }
  return map;
}

function formatValue(field: Field | undefined, value: ConditionValue | undefined): string {
  if (value === undefined || value === '') return '…';
  if (field?.type === 'select') {
    const option = field.options?.find((o) => o.value === value);
    if (option) return `“${option.label}”`;
  }
  return typeof value === 'string' ? `“${value}”` : String(value);
}

/**
 * Plain-English rendering, e.g. `“Number of employees” is at least 50`. Question
 * labels are quoted because they're often full questions ("How many…?").
 */
export function describeCondition(condition: Condition, fields: Map<string, { field: Field }>): string {
  const field = fields.get(condition.fieldId)?.field;
  const name = field ? `“${field.label || 'Untitled question'}”` : 'a removed question';
  const op = OPERATOR_LABELS[condition.operator];
  if (!operatorNeedsValue(condition.operator)) return `${name} ${op}`;
  return `${name} ${op} ${formatValue(field, condition.value)}`;
}

export function describeGroup(group: ConditionGroup, fields: Map<string, { field: Field }>): string {
  if (group.conditions.length === 0) return 'always';
  const joiner = group.match === 'all' ? ' and ' : ' or ';
  return group.conditions.map((c) => describeCondition(c, fields)).join(joiner);
}
