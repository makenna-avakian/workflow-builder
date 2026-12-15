import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { fn } from '@storybook/test';
import type { DraftItem, Field, ReviewDecision } from '../../engine';
import { SAMPLE_REGULATIONS, sampleDocument } from '../../samples';
import { DraftReviewItem } from './DraftReviewItem';

const sample = SAMPLE_REGULATIONS[0];
const document = sampleDocument(sample);
const byId = (id: string) => sample.items.find((i) => i.id === id) as DraftItem;
const fields = new Map<string, { field: Field }>();
for (const item of sample.items) if (item.kind === 'field') fields.set(item.field.id, { field: item.field });
const stepTitle = (id: string) => {
  const step = sample.items.find((i) => i.kind === 'step' && i.step.id === id);
  return step?.kind === 'step' ? step.step.title : id;
};
const clauseLabel = (id: string) => document.clauses.find((c) => c.id === id)?.label ?? id;

const meta = {
  title: 'Draft review/DraftReviewItem',
  component: DraftReviewItem,
  tags: ['autodocs'],
  args: {
    item: byId('item-mh-volume'),
    decision: { status: 'pending' },
    onDecide: fn(),
    onActivate: fn(),
    fields,
    stepTitle,
    clauseLabel,
  },
  decorators: [(Story) => <div style={{ maxWidth: 560 }}><Story /></div>],
} satisfies Meta<typeof DraftReviewItem>;

export default meta;
type Story = StoryObj<typeof meta>;

export const ConfidentField: Story = {};

/** The model flagged ambiguity ("adequate space" is undefined). */
export const NeedsReview: Story = { args: { item: byId('item-mh-space') } };

export const BranchRule: Story = { args: { item: byId('item-mh-r-food'), isActive: true } };

export const Step: Story = { args: { item: byId('item-mh-business') } };

export const LowConfidenceStep: Story = { args: { item: byId('item-mh-enforcement') } };

export const Accepted: Story = { args: { decision: { status: 'accepted' } } };

export const Rejected: Story = { args: { item: byId('item-mh-enforcement'), decision: { status: 'rejected' } } };

/** Click through Accept / Edit / Reject / Undo. */
export const Interactive: Story = {
  args: { item: byId('item-mh-r-under-threshold') },
  render: (args) => {
    const [decision, setDecision] = useState<ReviewDecision>({ status: 'pending' });
    const [active, setActive] = useState(false);
    return <DraftReviewItem {...args} decision={decision} onDecide={setDecision} isActive={active} onActivate={() => setActive((a) => !a)} />;
  },
};
