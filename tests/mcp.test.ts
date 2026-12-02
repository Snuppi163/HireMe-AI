import { rm, mkdtemp } from 'node:fs/promises';
import { join } from 'node:path';
import { build } from 'esbuild';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { expect, it } from 'vitest';

it('подключается по MCP stdio, публикует схемы и выполняет все три инструмента', async () => {
  const directory = await mkdtemp(join(process.cwd(), 'node_modules', '.hireme-mcp-'));
  const outfile = join(directory, 'server.mjs');
  const client = new Client({ name: 'hireme-test', version: '1.0.0' });
  try {
    await build({ entryPoints: ['apps/mcp/src/index.ts'], outfile, bundle: true, platform: 'node',
      format: 'esm', external: ['@modelcontextprotocol/sdk', 'zod'] });
    await client.connect(new StdioClientTransport({ command: process.execPath, args: [outfile] }));
    const tools = (await client.listTools()).tools;
    expect(tools.map(item => item.name)).toEqual(['search_records', 'validate_record', 'preview_import']);
    const record = { id: 'demo-900', title: 'Тестовая запись', category: 'support' };
    const inputs = [
      { name: 'search_records', arguments: { query: 'ноутбук' } },
      { name: 'validate_record', arguments: { record } },
      { name: 'preview_import', arguments: { records: [record] } },
    ];
    for (const [index, input] of inputs.entries()) {
      const result = await client.callTool(input);
      expect(result.isError).not.toBe(true);
      expect(JSON.stringify(result.content)).toContain(['demo-100', 'valid', 'dryRun'][index]);
    }
  } finally {
    await client.close();
    await rm(directory, { recursive: true, force: true });
  }
});
