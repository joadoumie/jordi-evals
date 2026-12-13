// @ts-check
import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import mdx from '@astrojs/mdx';

// Project site: served from https://joadoumie.github.io/jordi-evals/
// Every internal link goes through src/lib/url.ts so the base path is never hardcoded.
export default defineConfig({
  site: 'https://joadoumie.github.io',
  base: '/jordi-evals',
  integrations: [react(), mdx()],
  // agent worktrees live inside the main checkout (see AGENTS.md). keep the dev server out of them.
  vite: { server: { watch: { ignored: ['**/.worktrees/**', '**/.claude/worktrees/**'] } } },
});
