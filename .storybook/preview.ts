import type { Preview } from '@storybook/react';
import '../src/styles/global.css';

const preview: Preview = {
  parameters: {
    layout: 'padded',
    controls: {
      matchers: { color: /(background|color)$/i, date: /Date$/i },
    },
    backgrounds: {
      default: 'paper',
      values: [
        { name: 'paper', value: '#f7f5ef' },
        { name: 'white', value: '#ffffff' },
      ],
    },
    a11y: {
      // Check stories against WCAG 2.0/2.1 level A and AA rules in the a11y panel.
      config: {},
      options: { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } },
    },
  },
};

export default preview;
