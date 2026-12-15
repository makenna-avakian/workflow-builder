import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { fn } from '@storybook/test';
import type { ConditionGroup } from '../../engine';
import { ConditionBuilder } from './ConditionBuilder';
import type { FieldChoice } from './ConditionBuilder';

const fields: FieldChoice[] = [
  { stepTitle: 'About your business', field: { id: 'employees', label: 'Number of employees', type: 'number' } },
  {
    stepTitle: 'About your business',
    field: {
      id: 'kind',
      label: 'Business type',
      type: 'select',
      options: [
        { value: 'restaurant', label: 'Restaurant or café' },
        { value: 'grocery', label: 'Grocery store' },
      ],
    },
  },
  { stepTitle: 'Containers', field: { id: 'space', label: 'Enough space for bins?', type: 'yesno' } },
  { stepTitle: 'Reporting', field: { id: 'due', label: 'Report date', type: 'date' } },
];

const largeEmployers: ConditionGroup = {
  match: 'all',
  conditions: [{ id: 'c1', fieldId: 'employees', operator: 'gte', value: 50 }],
};

const meta = {
  title: 'Builder/ConditionBuilder',
  component: ConditionBuilder,
  tags: ['autodocs'],
  args: { group: largeEmployers, fields, onChange: fn() },
  decorators: [(Story) => <div style={{ maxWidth: 680 }}><Story /></div>],
} satisfies Meta<typeof ConditionBuilder>;

export default meta;
type Story = StoryObj<typeof meta>;

/** "If employees ≥ 50, show step 4": try changing things. */
export const Interactive: Story = {
  render: (args) => {
    const [group, setGroup] = useState<ConditionGroup>(args.group);
    return <ConditionBuilder {...args} group={group} onChange={setGroup} />;
  },
};

export const AnyOf: Story = {
  args: {
    group: {
      match: 'any',
      conditions: [
        { id: 'c1', fieldId: 'kind', operator: 'equals', value: 'restaurant' },
        { id: 'c2', fieldId: 'kind', operator: 'equals', value: 'grocery' },
      ],
    },
  },
};

export const Empty: Story = { args: { group: { match: 'all', conditions: [] } } };

export const MissingField: Story = {
  args: { group: { match: 'all', conditions: [{ id: 'c1', fieldId: 'deleted-field', operator: 'isTrue' }] } },
};

export const NoFieldsYet: Story = { args: { fields: [], group: { match: 'all', conditions: [] } } };
