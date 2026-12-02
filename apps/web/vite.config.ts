import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import branding from '../../packages/core/src/branding.json' with { type: 'json' };

export default defineConfig({
  plugins: [react(), {
    name: 'portfolio-branding',
    transformIndexHtml: html => html.replace('{{PORTFOLIO_TITLE}}', branding.title)
      .replace('{{PORTFOLIO_SUBTITLE}}', branding.subtitle),
  }],
  envDir: fileURLToPath(new URL('../../', import.meta.url)),
  base: process.env.PAGES_BASE_PATH || '/',
  server: { port: 3000, strictPort: true },
});
