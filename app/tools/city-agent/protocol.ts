const tools = [
  [
    'city.get_state',
    'Read camera, player, performance, map version, pinned point and latest message.',
  ],
  [
    'city.capture_screenshot',
    'Capture the current game canvas (JPEG) if the player enabled screenshots.',
  ],
  ['city.highlight_selection', 'Pulse the pinned point in the game.'],
  [
    'city.propose_tree',
    'Preview one tree at the pinned point in /build. Only the player can apply it.',
  ],
  ['city.reply', 'Show a plain Ukrainian message in the game panel.'],
].map(([name, description]) => ({
  name,
  description,
  inputSchema: {
    type: 'object',
    additionalProperties: false,
    ...(name === 'city.reply'
      ? {
          properties: { text: { type: 'string', minLength: 1, maxLength: 8000 } },
          required: ['text'],
        }
      : { properties: {} }),
  },
}));

export function validCall(name: unknown, args: unknown) {
  if (!tools.some(t => t.name === name) || !args || typeof args !== 'object' || Array.isArray(args))
    return false;
  return name === 'city.reply'
    ? Object.keys(args).length === 1 &&
        'text' in args &&
        typeof args.text === 'string' &&
        args.text.trim().length > 0 &&
        args.text.length <= 8000
    : Object.keys(args).length === 0;
}

type Rpc = {
  jsonrpc: string;
  id?: number | string;
  method: string;
  params?: { protocolVersion?: string; name?: string; arguments?: unknown };
};
export async function handle(
  input: unknown,
  call: (name: string, args: unknown) => Promise<string>,
) {
  const req = input as Rpc;
  const fail = (code: number, message: string) => ({
    jsonrpc: '2.0',
    id: req?.id ?? null,
    error: { code, message },
  });
  if (req?.jsonrpc !== '2.0' || typeof req.method !== 'string')
    return fail(-32600, 'Invalid request');
  if (req.id === undefined) return;
  const ok = (result: unknown) => ({ jsonrpc: '2.0', id: req.id, result });
  const p = req.params;
  switch (req.method) {
    case 'initialize': {
      const versions = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
      return ok({
        protocolVersion: versions.find(v => v === p?.protocolVersion) ?? versions[0],
        capabilities: { tools: {} },
        serverInfo: { name: 'city', version: '1.0.0' },
      });
    }
    case 'ping':
      return ok({});
    case 'tools/list':
      return ok({ tools });
    case 'tools/call': {
      const args = p?.arguments === undefined ? {} : p.arguments;
      if (!p?.name || !validCall(p.name, args)) return fail(-32602, 'Invalid tool or arguments');
      try {
        const data = await call(p.name, args);
        return ok({
          content: [
            p.name === 'city.capture_screenshot'
              ? { type: 'image', mimeType: 'image/jpeg', data }
              : { type: 'text', text: data },
          ],
        });
      } catch (e) {
        return ok({ isError: true, content: [{ type: 'text', text: String(e) }] });
      }
    }
    default:
      return fail(-32601, 'Method not found');
  }
}
