import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { fn } from '@storybook/test';
import type { Step, Workflow } from '../../engine';
import { assembleWorkflow } from '../../engine';
import type { Decisions } from '../../engine';
import { SAMPLE_REGULATIONS, sampleDocument, starterWorkflow } from '../../samples';
import { StepEditor } from './StepEditor';

const meta = {
  title: 'Builder/StepEditor',
  component: StepEditor,
  tags: ['autodocs'],
  args: { workflow: starterWorkflow, step: starterWorkflow.steps[0], onChange: fn(), onDelete: fn() },
  decorators: [(Story) => <div style={{ maxWidth: 760 }}><Story /></div>],
} satisfies Meta<typeof StepEditor>;

export default meta;
type Story = StoryObj<typeof meta>;

function Stateful({ initial, stepIndex }: { initial: Workflow; stepIndex: number }) {
  const [workflow, setWorkflow] = useState(initial);
  const step = workflow.steps[stepIndex];
  const onChange = (next: Step) => setWorkflow({ ...workflow, steps: workflow.steps.map((s) => (s.id === next.id ? next : s)) });
  return <StepEditor step={step} workflow={workflow} onChange={onChange} sourceDocument={workflow.sourceDocument} />;
}

/** A step with two branches ("serves alcohol", "50+ employees") and a default route. */
export const WithBranches: Story = { render: () => <Stateful initial={starterWorkflow} stepIndex={0} /> };

export const EndsTheWorkflow: Story = { render: () => <Stateful initial={starterWorkflow} stepIndex={3} /> };

export const DeadEnd: Story = {
  args: {
    step: { id: 'lonely', title: 'A lonely step', fields: [], rules: [], defaultNext: null },
    workflow: { ...starterWorkflow, steps: [...starterWorkflow.steps, { id: 'lonely', title: 'A lonely step', fields: [], rules: [], defaultNext: null }] },
  },
};

const sample = SAMPLE_REGULATIONS[0];
const accepted: Decisions = Object.fromEntries(sample.items.map((i) => [i.id, { status: 'accepted' as const }]));
const drafted = assembleWorkflow(
  { id: 'story', name: sample.workflowName, document: sampleDocument(sample), startStepId: sample.startStepId, items: sample.items, providerLabel: 'demo', isDemo: true },
  accepted,
).workflow;

/** A step that came from an AI draft: source clauses are one click away. */
export const DraftedFromRegulation: Story = { render: () => <Stateful initial={drafted} stepIndex={2} /> };
