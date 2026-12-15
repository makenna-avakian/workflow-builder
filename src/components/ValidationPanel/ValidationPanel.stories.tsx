import type { Meta, StoryObj } from '@storybook/react';
import { fn } from '@storybook/test';
import { validateWorkflow } from '../../engine';
import { end, go, makeField, makeRule, makeStep, makeWorkflow } from '../../engine/testUtils';
import { starterWorkflow } from '../../samples';
import { ValidationPanel } from './ValidationPanel';

const messy = makeWorkflow([
  makeStep('start', {
    title: 'Start here',
    fields: [makeField('size', 'number', { label: 'Team size' })],
    rules: [makeRule('r1', go('ghost'), [{ fieldId: 'size', operator: 'gt', value: 10 }])],
    defaultNext: go('loop-a'),
  }),
  makeStep('loop-a', { title: 'Round and round', fields: [makeField('a')], defaultNext: go('loop-b') }),
  makeStep('loop-b', { title: 'And round again', fields: [makeField('b')], defaultNext: go('loop-a') }),
  makeStep('island', { title: 'Lonely island', fields: [makeField('c')], defaultNext: end() }),
  makeStep('cliff', { title: 'The cliff edge' }),
]);

const meta = {
  title: 'Builder/ValidationPanel',
  component: ValidationPanel,
  tags: ['autodocs'],
  args: { issues: validateWorkflow(messy), onSelectStep: fn(), stepTitle: (id: string) => messy.steps.find((s) => s.id === id)?.title ?? id },
  decorators: [(Story) => <div style={{ maxWidth: 420 }}><Story /></div>],
} satisfies Meta<typeof ValidationPanel>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Dead ends, a loop, a broken route and an unreachable step, all at once. */
export const LotsToFix: Story = {};

export const Healthy: Story = { args: { issues: validateWorkflow(starterWorkflow) } };

export const OnlyWarnings: Story = {
  args: {
    issues: validateWorkflow(
      makeWorkflow([
        makeStep('a', { title: 'Main', fields: [makeField('x', 'yesno', { label: 'Ready?' })], rules: [makeRule('r', end(), [{ fieldId: 'x', operator: 'isTrue' }])] }),
      ]),
    ),
  },
};
