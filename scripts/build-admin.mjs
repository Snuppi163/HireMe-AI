import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';

const worker = fileURLToPath(new URL('../apps/worker/', import.meta.url));
await build({
  absWorkingDir: worker,
  entryPoints: ['src/admin.browser.js'],
  outfile: 'src/assets/admin.bundle.txt',
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: ['es2022'],
  minify: true,
  loader: { '.ttf': 'binary' },
});
