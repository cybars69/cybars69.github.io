import { defineConfig } from 'astro/config';

// The build lands in dist/, which wrangler.jsonc uploads as the Worker's static assets on every deploy.
export default defineConfig({
  site: 'https://arsalan.sh',
  outDir: './dist',
  build: { format: 'directory' },
  // Code is one colour, with comments muted in src/lib/appnote.ts.
  markdown: { syntaxHighlight: false },
});
