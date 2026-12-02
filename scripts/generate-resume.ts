import { writeFile } from 'node:fs/promises';
import { defaultProfile } from '@hireme/core';
import { createResume } from '../apps/worker/src/pdf';

const resume = await createResume(defaultProfile);
await Promise.all([
  writeFile('apps/web/public/resume.pdf', resume),
  writeFile('apps/mobile/assets/resume.pdf', resume),
]);
