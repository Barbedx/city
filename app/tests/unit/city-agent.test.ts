import { expect, test } from 'bun:test';
import { open } from './cb-b0-harness';
import { handle, validCall } from '../../tools/city-agent/protocol';

const request = (method: string, params: unknown = {}) => ({
  jsonrpc: '2.0',
  id: 0,
  method,
  params,
});
const unexpected = async () => {
  throw Error('Unexpected tool call');
};

test('City MCP negotiates tools and never replies to notifications', async () => {
  const version = '2025-06-18';
  expect(
    await handle(request('initialize', { protocolVersion: version }), unexpected),
  ).toMatchObject({ id: 0, result: { protocolVersion: version, capabilities: { tools: {} } } });
  expect(
    await handle({ jsonrpc: '2.0', method: 'notifications/initialized' }, unexpected),
  ).toBeUndefined();
  expect(await handle(request('tools/list'), unexpected)).toMatchObject({
    result: {
      tools: expect.arrayContaining([expect.objectContaining({ name: 'city.propose_tree' })]),
    },
  });
});

test('No MCP calls to apply edits, override the pin, run code or pass extra arguments', async () => {
  for (const [name, args] of [
    ['city.apply', {}],
    ['city.propose_tree', { x: 1 }],
    ['city.exec', {}],
    ['city.reply', { text: ' ' }],
    ['city.reply', { text: 'a'.repeat(8001) }],
    ['city.get_state', null],
    ['city.get_state', []],
  ]) {
    expect(
      await handle(request('tools/call', { name, arguments: args }), unexpected),
    ).toMatchObject({ error: { code: -32602 } });
  }
  expect(validCall('city.reply', { text: 'Вітаю!' })).toBe(true);
});

test('MCP separates image payloads from permission failures', async () => {
  const capture = request('tools/call', { name: 'city.capture_screenshot' });
  expect(await handle(capture, async () => 'abc')).toMatchObject({
    result: { content: [{ type: 'image', mimeType: 'image/jpeg', data: 'abc' }] },
  });
  expect(
    await handle(capture, async () => {
      throw Error('Denied');
    }),
  ).toMatchObject({
    result: { isError: true, content: [{ type: 'text', text: 'Error: Denied' }] },
  });
});

test('Tree approval is a single snapped editor command with undo', () => {
  const h = open();
  try {
    const e = h.editor;
    e.snap = true;
    const preview = e.api.treePreview!(3.7, 9.1)!;
    expect(e.trees).toHaveLength(0);
    expect(preview.apply()).toBe(true);
    expect(preview.apply()).toBe(false);
    expect(e.trees[0]).toMatchObject({ x: 4, z: 9 });
    e.undo();
    expect(e.trees).toHaveLength(0);
    const stale = e.api.treePreview!(0, 0)!;
    e.snap = !e.snap;
    expect(stale.apply()).toBe(false);
  } finally {
    h.close();
  }
});
