import type { Meta, StoryObj } from '@storybook/react';
import { ConfidenceBadge } from './ConfidenceBadge';

const meta = {
  title: 'Draft review/ConfidenceBadge',
  component: ConfidenceBadge,
  tags: ['autodocs'],
  args: { score: 0.92 },
  argTypes: { score: { control: { type: 'range', min: 0, max: 1, step: 0.01 } } },
} satisfies Meta<typeof ConfidenceBadge>;

export default meta;
type Story = StoryObj<typeof meta>;

export const High: Story = {};
export const Medium: Story = { args: { score: 0.72 } };
export const Low: Story = { args: { score: 0.41 } };
export const NeedsReview: Story = {
  args: { score: 0.88, uncertainty: 'The ordinance never defines “adequate space.”' },
};
export const WithoutPercent: Story = { args: { score: 0.72, hidePercent: true } };

export const AllStates: Story = {
  render: () => (
    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
      <ConfidenceBadge score={0.95} />
      <ConfidenceBadge score={0.72} />
      <ConfidenceBadge score={0.4} />
      <ConfidenceBadge score={0.9} uncertainty="Ambiguous threshold" />
    </div>
  ),
};
