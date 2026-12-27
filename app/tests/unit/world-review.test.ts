import { expect, test } from 'bun:test';
import { parseEdits, serialize } from '../../src/build/session-file';

for (const snapshot of ['before', 'after']) {
  test(`district review · /build preserves the ${snapshot} road and seam vertex`, async () => {
    const path = new URL(`../../../map/review/${snapshot}.edits`, import.meta.url);
    const text = await Bun.file(path).text();
    const parsed = parseEdits(text);
    if (!parsed?.worldHash) throw new Error('Missing review base');
    const saved = JSON.parse(serialize(parsed.session, parsed.worldHash));
    expect(saved.roads).toEqual(JSON.parse(text).roads);
    expect(saved.base.worldHash).toBe('pilot-1');
  });
}
