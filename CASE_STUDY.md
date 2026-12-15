# Case study: Branchling

*Turning long, ambiguous rules into branching workflows people can trust*

**Role:** [PLACEHOLDER: your role in one line, e.g. "Solo: product, UX and front-end engineering"]
**Timeline:** [PLACEHOLDER: real duration and when, e.g. "4 weekends, Month YYYY"]
**Links:** [Live demo](https://makenna-avakian.github.io/workflow-builder/) (click **Start the guided demo**; it takes a few minutes) · [Storybook](https://makenna-avakian.github.io/workflow-builder/storybook/) · [Code](https://github.com/makenna-avakian/workflow-builder)
**Reading time:** about 7 minutes (tables skim fast). The TL;DR is enough for a first pass.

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
   linked to its source clause with a confidence level and an explicit "needs review" flag. An
   admin accepts, edits or rejects every item before it becomes part of the workflow.

**What's real and what's simulated:** the builder, branching engine, health check, review flow
and traceability are real and tested. The public demo's AI drafts are hand-written to simulate
a model (no API key can live on a static site), so the demo shows the *review experience*, not
model quality. The code also includes an optional live-model path (an example backend that calls
Claude), which isn't part of the public demo.

[PLACEHOLDER: one sentence on the outcome or your biggest takeaway, e.g. what changed in your
thinking about human review of AI output. Fill this in last.]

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

**The pattern isn't unique to city ordinances.** Anywhere rules decide what to ask (benefits
eligibility, permit applications, payer coverage criteria, patient intake) someone is hand-translating
dense policy into a branching form, and someone else later has to ask "why does it ask this?".

**Building workflows by hand is slow and error-prone.** Each branch is a chance to create a path
that dead-ends, a step nobody can reach, or a loop. And once it's built, nobody can easily answer
*"why does the form ask this?"*, because the link back to the rule lives in someone's head.

[PLACEHOLDER: 2–3 sentences from your own experience where turning rules or requirements into
software went wrong or took too long. A strong answer names the situation, what broke (a missed
edge case, a rework cycle, an audit question nobody could answer) and what it cost. Keep it
non-confidential and don't name the employer.]

## Who it's for

| User | What they need | What gets in their way |
| --- | --- | --- |
| **Compliance admin** (builds and maintains workflows) | Turn a new or changed rule into a correct workflow quickly, and defend every question if asked | Reading dense text, modelling branches by hand, no way to check for dead ends, no audit trail back to the rule |
| **End user** (business owner filling the form) | Answer only what applies to them, in plain language, and know when they're done | Long forms full of irrelevant questions, legal jargon, unclear outcomes |
| *Secondary:* reviewer / legal | Spot-check that the workflow matches the rule | No traceability from question to clause |

[PLACEHOLDER: how you know this, honestly. Either "I talked to N people who build forms for
regulated processes; the top pain was…" or "These are assumptions; the first thing I'd do is
interview 5 compliance admins to test X." Both are fine; saying it's an assumption is better
than implying research you didn't do.]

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
easy to explain in the UI ("branches are checked top to bottom"). For non-technical admins, each
branch also reads back as an **"In plain words"** sentence.

[PLACEHOLDER: one thing you'd do differently and why, e.g. "I'd test a visual graph canvas
against the list editor; I chose the list because…"]

### 2. AI drafts; humans approve every item

**Decision:** The AI output is a list of small, independent items (a step, a question, a branch).
Nothing is added to the workflow until a person accepts, edits or rejects each one. The "send to
builder" button stays disabled until every item has a decision.

**Why:** In compliance, a plausible-but-wrong question is worse than no question. Small items make
review fast and decisions meaningful, and keeping the human as the approver keeps accountability
where it belongs.

**Tradeoff:** Item-by-item review is slower than "accept all". I added a **bulk accept that only
covers high-confidence, unflagged items** (with one-click undo), so reviewers spend their attention
on the uncertain ones. The risk is rubber-stamping, so it's a metric to watch (see below), not just
a convenience. Rejecting a step can break routes to it, so the review screen shows an **"If you sent it
now…" health check** to make that consequence visible before sending.

### 3. Clause traceability and explicit uncertainty build trust

**Decision:** The app splits the regulation into clauses with stable ids *before* the AI sees it.
The model may only cite those ids; anything citing a clause that doesn't exist is dropped. Every
item shows its source clauses, and clicking it highlights them in the original text. Confidence
is shown as high / medium / low, and items the model is unsure about get a separate
**Needs review** state with the model's explanation of exactly what a human must decide
(e.g. *"'adequate space' is never defined"*).

**Why:** Reviewers trust what they can verify. Traceability turns "do I believe the AI?" into
"does this match § 6(a)?", which is a much easier question, and the links travel into the
builder so "why does the form ask this?" still has an answer months later. Separating *confidence* from
*uncertainty notes* matters: a model can be fairly sure of its interpretation while the text
itself is ambiguous, and the reviewer should hear about both.

**Tradeoff:** Clause splitting is rule-based (§ headings and (a)/(b) sub-clauses, with a paragraph
fallback), so oddly formatted documents get coarser clauses. That's acceptable for a first version
because it's deterministic and testable.

### 4. A demo-mode provider, so the public demo is safe

**Decision:** Drafting goes through a `DraftProvider` interface. The public site uses a
`SampleDraftProvider` that streams pre-written drafts for bundled sample regulations and is
clearly labelled "Sample AI draft (demo mode)". A second `AnthropicDraftProvider` calls a
backend you run yourself; the API key never touches the browser.

**Why:** A static site can't keep a secret, and a portfolio demo shouldn't spend someone's API
credits or send pasted text anywhere. Demo mode still exercises every UI state (streaming,
needs-review, errors, cancel), and swapping in a real model is a config change, not a rewrite.

**Tradeoff:** Demo mode can't draft arbitrary text (it says so with a friendly error), and because
I wrote the drafts myself they show the *experience* of AI drafting, not model quality. That needs
its own evaluation (see "What I'd do next").

### 5. Accessibility as a requirement, not a polish pass

Keyboard-first controls, visible focus, labelled inputs, status announced via `aria-live`,
confidence and severity shown with text and shape (never color alone), contrast-checked tokens,
and Storybook's a11y addon on every component. For a form that business owners must complete,
accessibility is a completion-rate issue, not just compliance.
[PLACEHOLDER: what you actually tested by hand, e.g. "Completed the demo keyboard-only and with
VoiceOver on macOS; found and fixed X." If you haven't yet, delete this line rather than claim it.]

### What I deliberately left out

Publishing and versioning, multi-user roles and approvals, auth, a visual graph canvas, and
computed values (fees, date math). Each matters for a real product; none was needed to test the
two bets above.

## Risks and how the design responds

| Risk | Design response | How I'd know it's working |
| --- | --- | --- |
| Reviewers rubber-stamp AI output | Bulk accept limited to high-confidence, unflagged items; every item needs a decision before sending | Time spent per item; acceptance rate of flagged items; post-publish corrections |
| The model invents a requirement | Model may only cite pre-split clause ids; uncited items are dropped with a visible warning | Share of items dropped by grounding checks, per prompt version |
| Ambiguous rule text gets a confident-looking answer | Separate "needs review" flag with the model's note on what a human must decide | Edit/reject rate on flagged vs. unflagged items |
| A rule changes after the workflow ships | Clause links make the affected questions findable | (Next: diff-aware re-drafting) |
| Sensitive text sent to a third party | Demo never calls a model; live mode goes through a backend you control | n/a for the prototype |

## What I'd measure

**North star: time from "rule received" to a correct, published workflow.** Faster only counts
if it stays correct, so it's paired with a correctness guardrail.

| Metric | Why it matters | How I'd instrument it | What I'd expect if the bets are right |
| --- | --- | --- | --- |
| **Time to build a workflow** (rule received → published) | The core promise | Timestamps for draft started, review finished, first publish; compare against a hand-built baseline | Clearly lower than the baseline |
| **% of AI items accepted unedited, by confidence band** | Draft quality and calibration in one view | Review decisions per item, sliced by band and by "needs review" flag | High band accepted far more often than low; flagged items edited or rejected more |
| **Form completion rate** (end users) | Branching should mean fewer irrelevant questions and fewer drop-offs | Starts vs. finishes per workflow; drop-off by step | Higher than the linear form it replaces |
| Health-check errors at publish | Proxy for correctness of hand edits | Count of errors/warnings when publishing | Near zero |
| Time to answer "why is this question here?" | Value of traceability for audits | Usability test task | Seconds, not a search through the source |

**Guardrails:** share of published workflows later corrected because of a wrong rule
interpretation (should not rise as speed improves), and time spent per reviewed item (a sharp
drop suggests rubber-stamping).

[PLACEHOLDER: optional. If you want numeric targets, add one or two you can defend (e.g. a
baseline you've seen for building a form by hand) rather than filling every row.]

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

[PLACEHOLDER: 3–5 honest reflections, one or two sentences each. Strong ones show a decision
that changed: "I started with X, noticed Y, switched to Z." Prompts: scoping the AI to drafting
only; designing for uncertainty (confidence vs. "needs review"); what the health check taught you
about where admins make mistakes; what you cut and why; working as PM + designer + engineer.]

## Appendix: how it's built

React 18 + TypeScript + Vite with plain CSS tokens; a framework-free engine in `src/engine/`
(conditions, graph validation, clause splitting, review assembly) covered by Vitest tests;
Storybook for every component; GitHub Actions deploys the app and Storybook to GitHub Pages.
Details in the [README](./README.md).
