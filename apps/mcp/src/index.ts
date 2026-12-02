import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { runTool, toolsDefinition } from '@hireme/demos';
import type { ToolName } from '@hireme/demos';

const server = new McpServer({ name: 'hireme-training-data', version: '1.0.0' });

for (const name of Object.keys(toolsDefinition) as ToolName[]) {
  const tool = toolsDefinition[name];
  server.registerTool(name, {
    title: tool.title,
    description: tool.description,
    inputSchema: tool.input,
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  }, (input: unknown) => ({
    content: [{ type: 'text' as const, text: JSON.stringify(runTool(name, input), null, 2) }],
  }));
}

await server.connect(new StdioServerTransport());
