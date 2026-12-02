import { build } from 'esbuild';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';

import { pathToFileURL } from 'node:url';

const directory = await mkdtemp(join(process.cwd(), 'node_modules', '.hireme-pdf-'));
try {
  const outfile = join(directory, 'resume.mjs');
  await build({ entryPoints: ['scripts/generate-resume.ts'], outfile, bundle: true, platform: 'node', format: 'esm', target: 'node22', external: ['pdf-lib', '@pdf-lib/fontkit'], loader: { '.ttf': 'binary' } });
  await import(pathToFileURL(outfile).href);
} finally {
  await rm(directory, { recursive: true, force: true });
}
