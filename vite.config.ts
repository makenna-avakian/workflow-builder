import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Base path resolution for GitHub Pages.
 *
 * A *project* page is served from https://<user>.github.io/<repo>/, so every
 * asset URL must be prefixed with "/<repo>/". Resolution order:
 *   1. VITE_BASE, if set (e.g. VITE_BASE=/workflow-builder/). Use "/" for a custom domain.
 *   2. On GitHub Actions, derive it from GITHUB_REPOSITORY ("owner/repo").
 *      A user/org page repo ("<user>.github.io") is served from the root.
 *   3. Otherwise "/" (local dev and `vite preview`).
 */
function resolveBase(): string {
  const explicit = process.env.VITE_BASE;
  if (explicit) return explicit.endsWith('/') ? explicit : `${explicit}/`;

  const repository = process.env.GITHUB_REPOSITORY;
  if (process.env.GITHUB_ACTIONS === 'true' && repository) {
    const repo = repository.split('/')[1] ?? '';
    if (!repo || repo.endsWith('.github.io')) return '/';
    return `/${repo}/`;
  }
  return '/';
}

export default defineConfig({
  base: resolveBase(),
  plugins: [react()],
});
