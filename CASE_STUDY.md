# Case study: Branchling

*Turning long, ambiguous rules into branching workflows people can trust*

**Role:** [PLACEHOLDER: e.g. "Product lead, design and front-end engineering (solo project)"]
**Timeline:** [PLACEHOLDER: e.g. "4 weekends, Month YYYY"]
**Links:** [Live demo](https://makenna-avakian.github.io/workflow-builder/) · [Storybook](https://makenna-avakian.github.io/workflow-builder/storybook/) · [Code](https://github.com/makenna-avakian/workflow-builder)

> **Draft note:** This is a working draft. Everything in `[PLACEHOLDER]` brackets is where my
> own experience, research or numbers belong. Branchling is a fictional product built as a
> clean-room portfolio piece; the regulations in it are invented.

---

## TL;DR

Compliance teams turn rules into forms by hand: they read a long, ambiguous regulation, decide
who it applies to, and build a wizard that asks the right questions in the right order. Branchling
explores two bets:

1. **Branching beats linear.** Real rules are full of thresholds and exemptions, so the builder
   is a graph with conditional routes, a live preview, and a health check for dead ends,
   unreachable steps and loops.
2. **AI should draft, humans should decide.** An AI proposes steps, questions and branches, each
   linked to its source clause with an honest confidence level. An admin accepts, edits or
   rejects every item before it becomes part of the workflow.

[PLACEHOLDER: one sentence on the outcome or what you learned, once you have it]

---

## The problem

**Compliance rules are long and ambiguous.** A single ordinance can mix definitions,
thresholds ("four or more cubic yards per week"), exemptions, deadlines and vague language
("adequate space", "substantial change in ownership"). Someone has to translate that into
questions a business owner can answer.

**Standard linear wizards can't express the logic.** Most form tools are a straight line of
pages, maybe with "show this field if…". Rules like *"if you're under the threshold you can opt
in; if you serve food, there's an organics step; if you have 50+ employees, name a coordinator"*
turn linear forms into either one giant form full of "skip if not applicable" or a pile of
separate forms.

**Building workflows by hand is slow and error-prone.** Each branch is a chance to create a path
that dead-ends, a step nobody can reach, or a loop. And once it's built, nobody can easily answer
*"why does the form ask this?"*, because the link back to the rule lives in someone's head.

[PLACEHOLDER: a short story from your own experience where a rule-to-form translation went
wrong or took too long, with any real (non-confidential) details you can share]

## Who it's for

| User | What they need | What gets in their way |
| --- | --- | --- |
| **Compliance admin** (builds and maintains workflows) | Turn a new or changed rule into a correct workflow quickly, and defend every question if asked | Reading dense text, modelling branches by hand, no way to check for dead ends, no audit trail back to the rule |
| **End user** (business owner filling the form) | Answer only what applies to them, in plain language, and know when they're done | Long forms full of irrelevant questions, legal jargon, unclear outcomes |
| *Secondary:* reviewer / legal | Spot-check that the workflow matches the rule | No traceability from question to clause |

[PLACEHOLDER: how you validated these users, e.g. "conversations with N people who build forms
for regulated processes", or note that this is an assumption to test]

## Key decisions and tradeoffs

### 1. Branching graph over a linear form

**Decision:** Model a workflow as steps connected by ordered rules ("first match wins") plus a
default route, rather than pages with show/hide conditions.

**Why:** Thresholds and exemptions are naturally *routes*: they change what comes next, not just
which field is visible. A graph also lets an outcome end the workflow early ("you're not
covered, thanks for checking!"), which is a big deal for end users.

**Tradeoff:** Graphs can be broken in ways lines can't (dead ends, unreachable steps, loops). So
the graph shipped together with a **health check** that runs on every edit and explains problems
in plain language with a jump-to-step button, plus a **live preview** to feel the result. I
chose "first matching rule wins" over a more expressive rules engine because it's predictable and
easy to explain in the UI ("branches are checked top to bottom").

[PLACEHOLDER: anything you'd do differently, e.g. a visual graph canvas vs. the list editor]

### 2. AI drafts; humans approve every item

**Decision:** The AI output is a list of small, independent items (a step, a question, a branch).
Nothing is added to the workflow until a person accepts, edits or rejects each one. The "send to
builder" button stays disabled until every item has a decision.

**Why:** In compliance, a plausible-but-wrong question is worse than no question. Small items make
review fast and decisions meaningful, and keeping the human as the approver keeps accountability
where it belongs.

**Tradeoff:** Item-by-item review is slower than "accept all". I added a **bulk accept that only
covers high-confidence, unflagged items**, so reviewers spend their attention on the uncertain
ones. Rejecting a step can break routes to it, so the review screen shows an **"If you sent it
now…" health check** to make that consequence visible before sending.

### 3. Clause traceability and explicit uncertainty build trust

**Decision:** The app splits the regulation into clauses with stable ids *before* the AI sees it.
The model may only cite those ids; anything citing a clause that doesn't exist is dropped. Every
item shows its source clauses, and clicking it highlights them in the original text. Confidence
is shown as high / medium / low, and items the model is unsure about get a separate
**Needs review** state with the model's explanation of exactly what a human must decide
(e.g. *"'adequate space' is never defined"*).

**Why:** Reviewers trust what they can verify. Traceability turns "do I believe the AI?" into
"does this match § 6(a)?", which is a much easier question. Separating *confidence* from
*uncertainty notes* matters: a model can be fairly sure of its interpretation while the text
itself is ambiguous, and the reviewer should hear about both.

**Tradeoff:** Clause splitting is rule-based (§ headings and (a)/(b) sub-clauses, with a paragraph
fallback), so oddly formatted documents get coarser clauses. That's acceptable for a first version
because it's deterministic and testable. Provenance also travels into the builder, so the
"why does the form ask this?" question has an answer later.

### 4. A demo-mode provider, so the public demo is safe

**Decision:** Drafting goes through a `DraftProvider` interface. The public site uses a
`SampleDraftProvider` that streams pre-written drafts for bundled sample regulations and is
clearly labelled "Sample AI draft (demo mode)". A second `AnthropicDraftProvider` calls a
backend you run yourself; the API key never touches the browser.

**Why:** A static GitHub Pages site can't keep a secret, and a portfolio demo shouldn't spend
someone's API credits or send pasted text anywhere. Demo mode still exercises every UI state
(streaming, needs-review, errors, cancel), and the interface means swapping in a real model is
a config change, not a rewrite.

**Tradeoff:** Demo mode can't draft arbitrary text, and says so with a friendly error.
I wrote the drafts myself, so they show the *experience* of AI drafting, not model quality.
Model quality needs its own evaluation (see below).

### 5. Accessibility as a requirement, not a polish pass

Keyboard-first controls, visible focus, labelled inputs, status announced via `aria-live`,
confidence and severity shown with text and shape (never color alone), contrast-checked tokens,
and Storybook's a11y addon on every component.
[PLACEHOLDER: results of any manual screen-reader or keyboard testing you did]

## What I'd measure

| Metric | Why it matters | How I'd instrument it | Target |
| --- | --- | --- | --- |
| **Time to build a workflow** (rule received → published) | The core promise: faster without losing correctness | Timestamps for draft started, review finished, first publish; compare against hand-built baseline | [PLACEHOLDER] |
| **% of AI items accepted unedited** | Draft quality; also calibration when sliced by confidence band | Review decisions per item, by confidence band and by "needs review" flag | [PLACEHOLDER] |
| **Form completion rate** (end users) | Branching should mean fewer irrelevant questions and fewer drop-offs | Starts vs. finishes per workflow; drop-off by step | [PLACEHOLDER] |
| Calibration: acceptance rate by confidence band | High-confidence items should really be accepted more | Same data as above | [PLACEHOLDER] |
| Health-check issues at publish | Proxy for correctness of hand edits | Count of errors/warnings when publishing | [PLACEHOLDER] |
| Time-to-answer "why is this question here?" | Value of traceability for audits | Usability test task | [PLACEHOLDER] |

Guardrail metrics: rate of published workflows later corrected because of a wrong rule
interpretation; reviewer trust (short survey) [PLACEHOLDER].

## What I'd do next

- **Evaluate the model for real:** a small hand-labelled set of regulations, scoring acceptance
  rate and calibration per prompt version (ideas in [`docs/draft-prompt.md`](./docs/draft-prompt.md)).
- **Diff-aware re-drafting:** when a rule is amended, draft only the changes and show which
  existing items are affected.
- **Computed values and date-aware rules** (fees by tier, "within 60 days of expiration"),
  which the AI currently flags as uncertain.
- **Visual graph view** alongside the list editor for larger workflows.
- **Usability testing** with [PLACEHOLDER: who] on the review flow.

## What I learned

[PLACEHOLDER: 3–5 honest reflections, e.g. on scoping the AI to drafting only, on designing
uncertainty states, on working as PM + designer + engineer]

## Appendix: how it's built

- React 18 + TypeScript + Vite, plain CSS with a small token set. No UI kit.
- Pure engine in `src/engine/` (schema, condition evaluation, graph validation for dead ends /
  unreachable steps / cycles, clause splitting, review assembly) with Vitest tests.
- Storybook 8 for every component; GitHub Actions builds the app and Storybook into a single
  GitHub Pages deployment.
