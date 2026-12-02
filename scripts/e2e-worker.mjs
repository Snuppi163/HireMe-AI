import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const state = mkdtempSync(join(tmpdir(), 'hireme-e2e-'));
const migrations = spawnSync('npm', ['run', 'db:local', '-w', '@hireme/worker', '--', '--persist-to', state], { stdio: 'inherit' });
if (migrations.status !== 0) {
  rmSync(state, { force: true, recursive: true });
  process.exit(1);
}
const worker = spawn('npm', ['run', 'dev', '-w', '@hireme/worker', '--', '--port', '8788', '--ip', '127.0.0.1',
  '--persist-to', state, '--var', 'DEV_ORIGIN:http://127.0.0.1:4173', '--var', 'AI_ENABLED:false',
  '--var', 'ADMIN_TOKEN:' + process.env.HIREME_TEST_TOKEN], { stdio: 'inherit', detached: true });

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    try { process.kill(-worker.pid, signal); } catch { /* Worker already stopped. */ }
  });
}
worker.on('exit', code => {
  rmSync(state, { force: true, recursive: true });
  process.exit(code ?? 0);
});
