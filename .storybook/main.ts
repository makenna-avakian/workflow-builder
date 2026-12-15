import type { StorybookConfig } from '@storybook/react-vite';
import { mergeConfig } from 'vite';

const config: StorybookConfig = {
  stories: ['../src/**/*.stories.@(ts|tsx)'],
  addons: ['@storybook/addon-essentials', '@storybook/addon-a11y'],
  framework: {
    name: '@storybook/react-vite',
    options: {},
  },
  docs: {},
  // Storybook is deployed to /<repo>/storybook/ on GitHub Pages. Relative asset
  // paths keep it working under any sub-path, regardless of the app's VITE_BASE.
  viteFinal: async (viteConfig) => mergeConfig(viteConfig, { base: './' }),
};

export default config;
