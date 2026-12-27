// `--offline` or CITY_OFFLINE=1 (scripts/offline.ts): the commands install and download nothing. A
// missing package folder or archive is named instead, and what is already in place is used as is.
import { afterEach, expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ensureInstalled, offline } from '../../../scripts/offline';
import { download, sha } from '../../../scripts/releases';

const realFetch = globalThis.fetch;
const calls: string[] = [];
globalThis.fetch = (async (input: Request | string | URL) => {
  calls.push(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);
  return new Response('tiles');
}) as typeof fetch;
afterEach(() => {
  delete process.env.CITY_OFFLINE;
  calls.length = 0;
});

test('offline is `--offline` on the command line or CITY_OFFLINE=1, nothing else', () => {
  expect(offline(['bun', 'scripts/dev.ts'], {})).toBe(false);
  expect(offline(['bun', 'scripts/dev.ts', '--offline'], {})).toBe(true);
  expect(offline(['bun', 'scripts/dev.ts'], { CITY_OFFLINE: '1' })).toBe(true);
  expect(offline(['bun', 'scripts/dev.ts'], { CITY_OFFLINE: '0' })).toBe(false);
});

test('offline: a missing node_modules is an error, not `bun install`; a present one passes', () => {
  const dir = mkdtempSync(join(tmpdir(), 'city-offline-'));
  try {
    process.env.CITY_OFFLINE = '1';
    expect(() => ensureInstalled(dir)).toThrow(/bun install --frozen-lockfile/);
    mkdirSync(join(dir, 'node_modules'));
    expect(() => ensureInstalled(dir)).not.toThrow();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('offline: an archive that is not in the cache is an error before any fetch', async () => {
  process.env.CITY_OFFLINE = '1';
  const cache = mkdtempSync(join(tmpdir(), 'city-offline-'));
  try {
    const entry = { release: 'map-1', archive: 'okhtyrka-tiles-x.tar', sha256: sha('tiles') };
    await expect(download(cache, entry)).rejects.toThrow(/--offline forbids downloads/);
    expect(calls).toEqual([]);
    // A verified archive in the cache is used without a call, offline or not.
    writeFileSync(join(cache, entry.archive), 'tiles');
    expect(await download(cache, entry)).toBe(join(cache, entry.archive));
    expect(calls).toEqual([]);
  } finally {
    rmSync(cache, { recursive: true, force: true });
  }
});

test('online: a missing archive is fetched from the pinned release and verified', async () => {
  const cache = mkdtempSync(join(tmpdir(), 'city-online-'));
  try {
    const entry = { release: 'map-1', archive: 'okhtyrka-tiles-x.tar', sha256: sha('tiles') };
    expect(await download(cache, entry)).toBe(join(cache, entry.archive));
    expect(calls).toEqual([
      'https://github.com/vovche/city/releases/download/map-1/okhtyrka-tiles-x.tar',
    ]);
  } finally {
    rmSync(cache, { recursive: true, force: true });
    globalThis.fetch = realFetch;
  }
});
