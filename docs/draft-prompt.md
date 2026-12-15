# Drafting prompt: regulation → workflow

This is the prompt the optional backend ([`examples/server`](../examples/server)) sends to the
Anthropic Messages API. The runnable copy lives in
[`examples/server/prompt.mjs`](../examples/server/prompt.mjs). Keep the two in sync.

The demo on GitHub Pages does **not** call this prompt. It uses `SampleDraftProvider`, which
returns pre-written drafts for the bundled fictional regulations.

## Design goals

| Goal | How the prompt and pipeline get there |
| --- | --- |
| **Traceable** | The browser splits the text into clauses with stable ids (`s4b` = § 4(b)) *before* the model sees it. The model may only cite those ids, and the client drops any item citing an id that doesn't exist. |
| **Structured** | Forced tool use (`tool_choice: { type: "tool", name: "emit_workflow_draft" }`) with a JSON Schema that mirrors Branchling's `DraftItem` type. |
| **Honest about uncertainty** | The model must give a calibrated `confidence` and fill `uncertainty` for ambiguous, open-ended or calculation-dependent language, while still proposing its best interpretation. |
| **Reviewable in small pieces** | Output is a flat list of steps, fields and rules (not one blob), so a human can accept, edit or reject each piece. |
| **Safe by construction** | The API key lives only on the server. The client re-validates shapes, clamps confidence, and nothing enters a workflow without a human decision. |

## Request

```http
POST https://api.anthropic.com/v1/messages
x-api-key: $ANTHROPIC_API_KEY        # server-side env var only
anthropic-version: 2023-06-01
content-type: application/json
```

```jsonc
{
  "model": "<ANTHROPIC_MODEL>",
  "max_tokens": 8000,
  "temperature": 0,
  "system": "<SYSTEM PROMPT below>",
  "tools": [ { "name": "emit_workflow_draft", "input_schema": { /* see prompt.mjs */ } } ],
  "tool_choice": { "type": "tool", "name": "emit_workflow_draft" },
  "messages": [ { "role": "user", "content": "<USER MESSAGE below>" } ]
}
```

## System prompt

```text
You turn regulations into DRAFT branching form workflows for a compliance admin to review.

Rules you must follow:
1. Ground every item in the provided clauses. Each item's "clauseIds" must only contain ids
   from the input. Never invent clauses, thresholds, fees, dates or definitions that are not
   in the text.
2. Prefer asking applicants plain-language questions (8th-grade reading level). Keep legal
   precision in the rationale, not the question.
3. Model eligibility thresholds, exemptions and "only if" requirements as branch rules
   (kind "rule") that route to extra steps or end the workflow with a clear outcome message.
4. Use these field types only: text, number, select, yesno, date. Use operators that fit
   the field type:
   text: equals, notEquals, contains, isEmpty, isNotEmpty
   number: equals, notEquals, gt, gte, lt, lte, isEmpty, isNotEmpty
   select: equals, notEquals, isEmpty, isNotEmpty (compare against option "value")
   yesno: isTrue, isFalse, isEmpty
   date: equals, before, after, isEmpty, isNotEmpty (ISO YYYY-MM-DD)
5. Order items as: a step, then that step's fields, then that step's rules. Rules are
   evaluated top to bottom; the first match wins, otherwise the step's defaultNext is used.
6. A rule may only check fields asked on the same step or an earlier step on every path to it.
7. Every step needs a way out (a defaultNext route or a rule that ends the workflow).
   Avoid loops.
8. Confidence is your honest probability (0 to 1) that a careful compliance expert would
   accept the item unchanged.
9. If the text is ambiguous, undefined, open-ended ("including but not limited to",
   "generally", "adequate", "substantial"), or requires a calculation or today's date,
   STILL draft your best interpretation but set "uncertainty" to one or two sentences
   explaining exactly what a human must decide. Lower the confidence accordingly.
10. Do not draft items for clauses that impose no applicant-facing requirement (purpose,
    enforcement, penalties) unless clearly useful; if you do, mark them uncertain.
11. Ids must be unique, lowercase, kebab-case, and stable (e.g. "step-business",
    "field-employees", "rule-large-employer").
```

## User message

```text
Draft a branching workflow for applicants who must comply with the regulation below.

<regulation title="{title}">
<clause id="s4a" label="§ 4(a)">
(a) Each covered business shall arrange for recycling collection service ...
</clause>
<clause id="s4b" label="§ 4(b)">
(b) A covered business with fifty (50) or more employees shall designate ...
</clause>
...
</regulation>

Call emit_workflow_draft exactly once.
```

## Expected tool input (abridged)

```json
{
  "name": "Maple Hollow recycling compliance",
  "startStepId": "step-business",
  "items": [
    {
      "id": "item-step-business",
      "kind": "step",
      "clauseIds": ["s2a", "s3a"],
      "confidence": 0.93,
      "rationale": "Coverage depends on waste volume and business type.",
      "step": { "id": "step-business", "title": "About your business", "defaultNext": { "kind": "step", "stepId": "step-service" } }
    },
    {
      "id": "item-field-employees",
      "kind": "field",
      "stepId": "step-business",
      "clauseIds": ["s4b"],
      "confidence": 0.9,
      "rationale": "50+ employees triggers the coordinator requirement.",
      "field": { "id": "field-employees", "label": "How many employees work on site?", "type": "number", "required": true, "min": 0 }
    },
    {
      "id": "item-rule-large",
      "kind": "rule",
      "stepId": "step-service",
      "clauseIds": ["s4b"],
      "confidence": 0.93,
      "rationale": "§ 4(b) applies at fifty or more employees.",
      "rule": {
        "id": "rule-large",
        "label": "50 or more employees",
        "when": { "match": "all", "conditions": [ { "id": "c1", "fieldId": "field-employees", "operator": "gte", "value": 50 } ] },
        "goTo": { "kind": "step", "stepId": "step-coordinator" }
      }
    },
    {
      "id": "item-field-space",
      "kind": "field",
      "stepId": "step-containers",
      "clauseIds": ["s6a"],
      "confidence": 0.52,
      "rationale": "The waiver applies when a business lacks adequate space.",
      "uncertainty": "The ordinance never defines “adequate space.” Decide whether a self-assessed yes/no is acceptable or whether measurable criteria are needed.",
      "field": { "id": "field-space", "label": "Do you have adequate space for recycling containers?", "type": "yesno", "required": true }
    }
  ]
}
```

## What the client does with it

1. `parseDraftItems()` ([`src/engine/draft.ts`](../src/engine/draft.ts)) checks every item's shape with the same
   reader used for JSON import, strips citations to unknown clauses, drops ungrounded items,
   and clamps confidence to 0–1. Anything dropped is listed for the reviewer.
2. Items stream into the review list with a confidence badge. Items with `uncertainty` or
   confidence below 0.6 are labelled **Needs review** and are excluded from bulk accept.
3. Only accepted or edited items are assembled into a workflow, and the health check
   (dead ends, unreachable steps, loops) runs on the result before it reaches the builder.

## Ideas to evaluate next

- A second "critic" pass that checks the draft against each clause and lowers confidence on
  disagreements.
- Asking for `uncertainty` as structured options (e.g. "50%" vs. "any transfer of control")
  so reviewers pick instead of type.
- An eval set of hand-labelled regulations to track acceptance rate per prompt version.
