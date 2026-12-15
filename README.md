# Branchling 🌱

**Grow branching workflows from the rulebook up.**

Branchling is a portfolio prototype with two layers:

1. **A branching wizard builder.** Build multi-step form workflows with steps, questions
   (text, number, dropdown, yes/no, date) and conditional branches ("if employees ≥ 50,
   go to *Recycling coordinator*"). Fill it out yourself in a live preview, and let the
   health check catch dead ends, unreachable steps and loops before anyone else does.
2. **AI drafting on top.** Paste a regulation and get a *draft* workflow where every step,
   question and branch links back to the clause it came from, shows how confident the AI
   is, and flags what it's unsure about. Nothing goes into the workflow until a human
   accepts, edits or rejects it.

> Branchling, the sample cities, states and ordinances are all fictional. The hosted demo runs
> in **demo mode**: AI drafts for the bundled sample regulations are pre-written, no model is
> called, and no API key ever ships to the browser.

| | |
| --- | --- |
| **Live app** | https://makenna-avakian.github.io/workflow-builder/ |
| **Storybook** | https://makenna-avakian.github.io/workflow-builder/storybook/ |
| **Case study** | [CASE_STUDY.md](./CASE_STUDY.md) |
| **Drafting prompt** | [docs/draft-prompt.md](./docs/draft-prompt.md) |

<!-- [PLACEHOLDER: add a screenshot or short GIF of the review flow, e.g. docs/branchling-demo.gif] -->

## Try it in a few minutes

Open the [live app](https://makenna-avakian.github.io/workflow-builder/) and click **Start the guided demo**:

1. **Draft.** Pick the Maple Hollow recycling ordinance and press **Draft my workflow**.
2. **Review.** Use **Accept all high-confidence**, then work through the flagged items. Click **Show in source**
   to see the clause behind any item, and watch the "If you sent it now…" check react when you reject a step.
3. **Build.** Send the accepted items to the builder. Open **Where this came from** on a step, and read a
   branch's **In plain words** summary.
4. **Fill it out.** Click **Try it as an applicant** and answer as a small office, then as a large restaurant.
   Different answers take different paths.

Hiring for product? The [case study](./CASE_STUDY.md) covers the problem, decisions, trade-offs, risks and metrics.

## How it flows

```mermaid
flowchart LR
    A["📜 Regulation text<br/>(pasted or sample)"] --> B["Split into clauses<br/>§ 4(b) → s4b"]
    B --> C{"DraftProvider"}
    C -->|demo mode| C1["SampleDraftProvider<br/>pre-written drafts"]
    C -->|optional| C2["AnthropicDraftProvider<br/>→ your backend → Claude"]
    C1 --> D["AI draft<br/>steps · questions · branches<br/>+ clause links + confidence"]
    C2 --> D
    D --> E["👩‍💼 Human review<br/>accept · edit · reject each item"]
    E -->|accepted items only| F["Workflow JSON<br/>(typed schema, v1)"]
    F --> G["Health check<br/>dead ends · unreachable · loops"]
    F --> H["Live preview<br/>fill it like an end user"]
    G -. fix in builder .-> F
```

## Features

**Builder**
- Steps with any number of questions; per-type options (required, min/max, dropdown options).
- Branch rules with AND/OR conditions, evaluated top to bottom, plus a default route
  ("otherwise go to…") or a finish message. Each branch reads back as an "In plain words" sentence.
- Health check: dead ends, missing fallbacks, broken routes, unreachable steps, loops (with the
  loop path), steps that can never finish, rules that check deleted or not-yet-asked fields,
  mismatched operators and empty dropdowns. Each issue links to the step.
- Live preview with real branching, required/range validation, path breadcrumbs and a
  friendly "stuck" state when it hits a dead end.
- Import/export JSON, autosave to `localStorage` (wrapped in `try/catch`, so private mode
  or a full quota just shows a message).

**AI drafting (human in the loop)**
- Clause-level traceability: click **Show in source** on any item to highlight its clauses;
  click a clause to filter the items that cite it.
- Confidence badges (high / medium / low) and a distinct **Needs review** state with the
  AI's explanation of what a human must decide. Shape + text, never color alone.
- Streaming-style progress, skeleton loading, cancel, and graceful errors (including a
  "simulate a hiccup" switch in demo mode). Decisions survive a retry.
- Bulk-accept only for high-confidence, unflagged items (with one-click undo); uncertain items always
  need a person.
- "If you sent it now…" health check, so reviewers see the consequence of rejecting a step.
- Provenance travels into the builder: edited/accepted items keep their clause links.

**Quality**
- Pure, framework-free engine in `src/engine/` with Vitest tests.
- Every UI component has Storybook stories, checked with the a11y addon (WCAG 2.1 A/AA rules).
- Keyboard-first: visible focus rings, labelled controls, focus moves to the new step in the
  preview, `aria-live` status for drafting progress, reduced-motion support.

## Project structure

```
src/
  engine/        Pure TypeScript: schema types, condition evaluation, navigation,
                 graph validation, JSON parsing, storage, clause splitting, draft review
  providers/     DraftProvider interface, SampleDraftProvider, AnthropicDraftProvider
  samples/       Fictional regulations, their pre-written drafts, starter workflow
  components/    StepEditor, FieldEditor, ConditionBuilder, WizardPreview, ValidationPanel,
                 ClauseTraceView, DraftReviewItem, ConfidenceBadge (+ *.stories.tsx)
  app/           App shell, BuilderView, DraftView, StepList
  styles/        tokens.css (small design-token set), global.css
examples/server/ Example serverless endpoint that would call the Anthropic Messages API
docs/            Drafting prompt
```

## Run it locally

Requires Node 22 (see `.nvmrc`).

```bash
npm install
npm run dev            # app at http://localhost:5173
npm test               # Vitest (engine, samples, providers)
npm run typecheck      # tsc for app + config files
npm run build          # production build into dist/
npm run storybook      # component workshop at http://localhost:6006
npm run build-storybook
```

### Optional: live AI drafting

The static site never contains an API key. To try live drafting, run the example backend and
point the app at it:

```bash
ANTHROPIC_API_KEY=... ALLOWED_ORIGIN=http://localhost:5173 node examples/server/local-dev.mjs
VITE_DRAFT_ENDPOINT=http://localhost:8787/api/draft npm run dev
```

See [examples/server/README.md](./examples/server/README.md) for details and caveats.

## Deploy to GitHub Pages

The workflow in `.github/workflows/deploy.yml` runs on every push to `main`:

1. Builds the app into `dist/` with the correct base path.
2. Builds Storybook into `dist/storybook/`.
3. Uploads `dist/` with `actions/upload-pages-artifact` and publishes with `actions/deploy-pages`.

**One-time setup:** in the repository, go to **Settings → Pages → Build and deployment →
Source: GitHub Actions**. Then push to `main` (or run the workflow manually from the
Actions tab).

### Base path

A project page is served from `https://<user>.github.io/<repo>/`, so every asset URL needs
the `/<repo>/` prefix. `vite.config.ts` resolves `base` in this order:

1. `VITE_BASE` if set. The deploy workflow sets it to `/${{ github.event.repository.name }}/`,
   which is `/workflow-builder/` for this repo.
2. On GitHub Actions, derived from `GITHUB_REPOSITORY` (a `<user>.github.io` repo gets `/`).
3. Otherwise `/` for local dev.

If you rename the repo, nothing needs to change. If you add a custom domain, set
`VITE_BASE: /` in the deploy workflow. Storybook always builds with relative asset
paths (`base: './'` in `.storybook/main.ts`), so it works under `/storybook/` regardless.

`CI` (`.github/workflows/ci.yml`) runs install, typecheck, tests and both builds on pushes
and pull requests. Commit `package-lock.json` after your first `npm install` so CI can use
`npm ci`.

## The workflow schema

Workflows are plain JSON (`schemaVersion: 1`). A trimmed example:

```json
{
  "schemaVersion": 1,
  "id": "starter-cafe-seating",
  "name": "Sidewalk café seating permit",
  "startStepId": "cafe",
  "steps": [
    {
      "id": "cafe",
      "title": "Your café",
      "fields": [{ "id": "employees", "label": "Number of employees", "type": "number", "required": true }],
      "rules": [
        {
          "id": "r-large",
          "when": { "match": "all", "conditions": [{ "id": "c1", "fieldId": "employees", "operator": "gte", "value": 50 }] },
          "goTo": { "kind": "step", "stepId": "access" }
        }
      ],
      "defaultNext": { "kind": "step", "stepId": "layout" }
    }
  ]
}
```

Drafted items also carry `source: { clauseIds, confidence, review }`, and the workflow keeps
the `sourceDocument` so the builder can show "Where this came from".

## License

[MIT](./LICENSE) © 2026 Makenna Avakian
