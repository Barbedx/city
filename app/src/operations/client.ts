import { STATS_URL } from '../stats/address';
import { DEVICE_CODE, EMPTY_CONFIG, readGameConfig, readSettings } from './config';

const DEVICE = 'bell.support-device';
const START_WAIT_MS = 900;

export function operationsEndpoint(): URL | null {
  const base = import.meta.env.VITE_OPERATIONS_URL ?? STATS_URL;
  if (!base || typeof location === 'undefined') return null;
  try {
    return new URL('/api/game/config', new URL(base, location.href));
  } catch {
    return null;
  }
}

export function supportCode(storage: Storage | null): string | null {
  try {
    const code = storage?.getItem(DEVICE);
    return code && DEVICE_CODE.test(code) ? code : null;
  } catch {
    return null;
  }
}

export function changeSupportCode(storage: Storage, enabled: boolean): void {
  if (!enabled) return storage.removeItem(DEVICE);
  if (!supportCode(storage)) {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    storage.setItem(DEVICE, Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join(''));
  }
}

export async function loadOperations(storage: Storage | null) {
  const fallback = { config: EMPTY_CONFIG, settings: {} };
  try {
    const endpoint = operationsEndpoint();
    if (!endpoint) return fallback;
    const response = await fetch(endpoint, {
      method: 'POST',
      body: JSON.stringify({ code: supportCode(storage) ?? undefined }),
      signal: AbortSignal.timeout(START_WAIT_MS),
      credentials: 'omit',
    });
    if (!response.ok) return fallback;
    const data = await response.json();
    return {
      config: readGameConfig(data?.config) ?? EMPTY_CONFIG,
      settings: readSettings(data?.settings) ?? {},
    };
  } catch {
    return fallback;
  }
}
