import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { fn } from '@storybook/test';
import type { Field } from '../../engine';
import { FieldEditor } from './FieldEditor';

const meta = {
  title: 'Builder/FieldEditor',
  component: FieldEditor,
  tags: ['autodocs'],
  args: {
    field: { id: 'employees', label: 'How many employees work on site?', type: 'number', required: true, min: 0 },
    onChange: fn(),
    onRemove: fn(),
  },
  decorators: [(Story) => <div style={{ maxWidth: 640 }}><Story /></div>],
} satisfies Meta<typeof FieldEditor>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Fully interactive: edits update local state. */
export const Interactive: Story = {
  render: (args) => {
    const [field, setField] = useState<Field>(args.field);
    return <FieldEditor {...args} field={field} onChange={setField} />;
  },
};

export const Dropdown: Story = {
  args: {
    field: {
      id: 'kind',
      label: 'What kind of business is it?',
      type: 'select',
      options: [
        { value: 'restaurant', label: 'Restaurant or café' },
        { value: 'grocery', label: 'Grocery store' },
        { value: 'office', label: 'Office or retail' },
      ],
    },
  },
};

export const DraftedFromClause: Story = {
  args: {
    field: { id: 'space', label: 'Do you have adequate space for containers?', type: 'yesno', required: true },
    sourceLabel: '§ 6(a)',
    onMoveUp: fn(),
    onMoveDown: fn(),
  },
};
