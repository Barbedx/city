import { createInterface } from 'node:readline';
import { socket } from './local';
import { handle } from './protocol';

async function call(name: string, args: unknown) {
  const response = await fetch('http://localhost/tool', {
    unix: socket,
    method: 'POST',
    body: JSON.stringify({ name, args }),
    signal: AbortSignal.timeout(12000),
  }).catch(() => {
    throw Error('Start bun run dev:agent and open the MCP panel.');
  });
  const text = await response.text();
  if (!response.ok) throw Error(text);
  return text;
}

for await (const line of createInterface({ input: process.stdin })) {
  try {
    const result = await handle(JSON.parse(line), call);
    if (result) console.log(JSON.stringify(result));
  } catch {
    console.log(
      JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }),
    );
  }
}
