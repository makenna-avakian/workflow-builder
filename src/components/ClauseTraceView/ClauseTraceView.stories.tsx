import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { fn } from '@storybook/test';
import { SAMPLE_REGULATIONS, sampleDocument } from '../../samples';
import { ClauseTraceView } from './ClauseTraceView';

const sample = SAMPLE_REGULATIONS[0];
const document = sampleDocument(sample);
const citationCounts: Record<string, number> = {};
for (const item of sample.items) for (const id of item.clauseIds) citationCounts[id] = (citationCounts[id] ?? 0) + 1;

const meta = {
  title: 'Draft review/ClauseTraceView',
  component: ClauseTraceView,
  tags: ['autodocs'],
  args: { document, onClauseSelect: fn() },
  decorators: [(Story) => <div style={{ maxWidth: 640 }}><Story /></div>],
} satisfies Meta<typeof ClauseTraceView>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Plain: Story = { args: { onClauseSelect: undefined } };

/** The "adequate space" field is selected, so § 6(a) lights up. */
export const HighlightingASource: Story = { args: { highlightedClauseIds: ['s6a'], citationCounts } };

export const MultipleSources: Story = { args: { highlightedClauseIds: ['s2a', 's3b'], citationCounts } };

export const ClickToFilter: Story = {
  render: (args) => {
    const [selected, setSelected] = useState<string | null>(null);
    return (
      <ClauseTraceView
        {...args}
        citationCounts={citationCounts}
        selectedClauseId={selected}
        highlightedClauseIds={selected ? [selected] : []}
        onClauseSelect={(id) => setSelected((s) => (s === id ? null : id))}
      />
    );
  },
};
