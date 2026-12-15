import type { Meta, StoryObj } from '@storybook/react';
import { fn } from '@storybook/test';
import { assembleWorkflow } from '../../engine';
import type { Decisions } from '../../engine';
import { makeField, makeStep, makeWorkflow, go } from '../../engine/testUtils';
import { SAMPLE_REGULATIONS, sampleDocument, starterWorkflow } from '../../samples';
import { WizardPreview } from './WizardPreview';

const meta = {
  title: 'Builder/WizardPreview',
  component: WizardPreview,
  tags: ['autodocs'],
  args: { workflow: starterWorkflow, onActiveStepChange: fn() },
} satisfies Meta<typeof WizardPreview>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Try 50+ employees and "serves alcohol" to see different branches. */
export const CafeSeatingPermit: Story = {};

const sample = SAMPLE_REGULATIONS[1];
const decisions: Decisions = Object.fromEntries(sample.items.map((i) => [i.id, { status: 'accepted' as const }]));
const renewal = assembleWorkflow(
  { id: 'renewal', name: sample.workflowName, document: sampleDocument(sample), startStepId: sample.startStepId, items: sample.items, providerLabel: 'demo', isDemo: true },
  decisions,
).workflow;

/** The fully accepted New Calloway renewal draft. Say the license expired 45 days ago. */
export const LicenseRenewal: Story = { args: { workflow: renewal } };

/** A step with no way out: continuing shows the friendly "stuck" state. */
export const DeadEnd: Story = {
  args: {
    workflow: makeWorkflow([
      makeStep('a', { title: 'Say hi', fields: [makeField('hi', 'text', { label: 'Your name', required: true })], defaultNext: go('b') }),
      makeStep('b', { title: 'The end of the road', fields: [makeField('why', 'yesno', { label: 'Did you expect this?' })] }),
    ]),
  },
};

export const EmptyWorkflow: Story = { args: { workflow: makeWorkflow([]) } };
