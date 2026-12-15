/**
 * Prompt + tool schema for drafting a Branchling workflow from regulation clauses.
 * Kept in sync with docs/draft-prompt.md (the human-readable version).
 *
 * We force a single tool call (`emit_workflow_draft`) so the model's answer is
 * structured JSON that matches Branchling's DraftItem shape. The browser then
 * re-validates every item (see src/engine/draft.ts → parseDraftItems).
 */

export const SYSTEM_PROMPT = `You turn regulations into DRAFT branching form workflows for a compliance admin to review.

Rules you must follow:
1. Ground every item in the provided clauses. Each item's "clauseIds" must only contain ids from the input. Never invent clauses, thresholds, fees, dates or definitions that are not in the text.
2. Prefer asking applicants plain-language questions (8th-grade reading level). Keep legal precision in the rationale, not the question.
3. Model eligibility thresholds, exemptions and "only if" requirements as branch rules (kind "rule") that route to extra steps or end the workflow with a clear outcome message.
4. Use these field types only: text, number, select, yesno, date. Use operators that fit the field type:
   text: equals, notEquals, contains, isEmpty, isNotEmpty
   number: equals, notEquals, gt, gte, lt, lte, isEmpty, isNotEmpty
   select: equals, notEquals, isEmpty, isNotEmpty (compare against option "value")
   yesno: isTrue, isFalse, isEmpty
   date: equals, before, after, isEmpty, isNotEmpty (ISO YYYY-MM-DD)
5. Order items as: a step, then that step's fields, then that step's rules. Rules are evaluated top to bottom; the first match wins, otherwise the step's defaultNext is used.
6. A rule may only check fields asked on the same step or an earlier step on every path to it.
7. Every step needs a way out (a defaultNext route or a rule that ends the workflow). Avoid loops.
8. Confidence is your honest probability (0 to 1) that a careful compliance expert would accept the item unchanged.
9. If the text is ambiguous, undefined, open-ended ("including but not limited to", "generally", "adequate", "substantial"), or requires a calculation or today's date, STILL draft your best interpretation but set "uncertainty" to one or two sentences explaining exactly what a human must decide. Lower the confidence accordingly.
10. Do not draft items for clauses that impose no applicant-facing requirement (purpose, enforcement, penalties) unless clearly useful; if you do, mark them uncertain.
11. Ids must be unique, lowercase, kebab-case, and stable (e.g. "step-business", "field-employees", "rule-large-employer").`;

export function buildUserMessage({ title, clauses }) {
  const body = clauses.map((c) => `<clause id="${c.id}" label="${c.label}">\n${c.text}\n</clause>`).join('\n');
  return `Draft a branching workflow for applicants who must comply with the regulation below.

<regulation title="${title}">
${body}
</regulation>

Call emit_workflow_draft exactly once.`;
}

const target = {
  type: 'object',
  description: 'Where to go next: another step, or the end of the workflow.',
  properties: {
    kind: { type: 'string', enum: ['step', 'end'] },
    stepId: { type: 'string', description: 'Required when kind is "step".' },
    outcome: { type: 'string', description: 'Friendly message shown when the workflow ends.' },
  },
  required: ['kind'],
};

const field = {
  type: 'object',
  properties: {
    id: { type: 'string' },
    label: { type: 'string', description: 'The question, in plain language.' },
    type: { type: 'string', enum: ['text', 'number', 'select', 'yesno', 'date'] },
    required: { type: 'boolean' },
    helpText: { type: 'string' },
    options: {
      type: 'array',
      items: { type: 'object', properties: { value: { type: 'string' }, label: { type: 'string' } }, required: ['value', 'label'] },
    },
    min: { type: 'number' },
    max: { type: 'number' },
  },
  required: ['id', 'label', 'type'],
};

const rule = {
  type: 'object',
  properties: {
    id: { type: 'string' },
    label: { type: 'string', description: 'Short human name, e.g. "50 or more employees".' },
    when: {
      type: 'object',
      properties: {
        match: { type: 'string', enum: ['all', 'any'] },
        conditions: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              id: { type: 'string' },
              fieldId: { type: 'string' },
              operator: {
                type: 'string',
                enum: ['equals', 'notEquals', 'contains', 'gt', 'gte', 'lt', 'lte', 'before', 'after', 'isTrue', 'isFalse', 'isEmpty', 'isNotEmpty'],
              },
              value: { type: ['string', 'number', 'boolean'] },
            },
            required: ['id', 'fieldId', 'operator'],
          },
        },
      },
      required: ['match', 'conditions'],
    },
    goTo: target,
  },
  required: ['id', 'when', 'goTo'],
};

export const DRAFT_TOOL = {
  name: 'emit_workflow_draft',
  description: 'Return the drafted workflow as a list of reviewable items, each grounded in source clauses.',
  input_schema: {
    type: 'object',
    properties: {
      name: { type: 'string', description: 'Short workflow name.' },
      startStepId: { type: 'string' },
      items: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            id: { type: 'string', description: 'Unique item id, e.g. "item-field-employees".' },
            kind: { type: 'string', enum: ['step', 'field', 'rule'] },
            clauseIds: { type: 'array', items: { type: 'string' }, minItems: 1 },
            confidence: { type: 'number', minimum: 0, maximum: 1 },
            rationale: { type: 'string', description: 'One or two sentences citing the clause logic.' },
            uncertainty: { type: 'string', description: 'Only when a human must make a judgment call. Explain what to decide.' },
            stepId: { type: 'string', description: 'For field and rule items: the step they belong to.' },
            step: {
              type: 'object',
              description: 'For step items.',
              properties: {
                id: { type: 'string' },
                title: { type: 'string' },
                description: { type: 'string' },
                defaultNext: { anyOf: [target, { type: 'null' }] },
              },
              required: ['id', 'title', 'defaultNext'],
            },
            field: { ...field, description: 'For field items.' },
            rule: { ...rule, description: 'For rule items.' },
          },
          required: ['id', 'kind', 'clauseIds', 'confidence', 'rationale'],
        },
      },
    },
    required: ['name', 'startStepId', 'items'],
  },
};
