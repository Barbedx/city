import { DAYS } from '../../app/src/calendar/calendar';
import {
  DEVICE_CODE,
  EMPTY_CONFIG,
  readGameConfig,
  readSettings,
  validDay,
} from '../../app/src/operations/config';
import type { AdminStorage } from './admin-object';
import { verifyWebhookSecret } from './tg-bridge';

const NO_STORE = { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' };
const PERIOD = /^\d{4}-\d{2}(-\d{2})?$/;
const CONFIG = 'game';
const MAX_BODY = 64_000;
const profile = (code: string) => 'device:' + code;

export interface AdminServices {
  storage?: AdminStorage;
  secret?: string;
  report(from: string, to: string): Promise<unknown>;
  chat(): Promise<unknown> | undefined;
}

const answer = (status: number, headers = {}) =>
  new Response(null, { status, headers: { ...NO_STORE, ...headers } });
const json = (value: unknown, headers = {}) =>
  Response.json(value, { headers: { ...NO_STORE, ...headers } });

async function body(request: Request, cap: number): Promise<unknown> {
  const size = Number(request.headers.get('content-length'));
  if (size > cap || !request.body) throw new RangeError();
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0;
  let raw = '';
  try {
    for (;;) {
      const part = await reader.read();
      if (part.done) break;
      bytes += part.value.byteLength;
      if (bytes > cap) {
        await reader.cancel();
        throw new RangeError();
      }
      raw += decoder.decode(part.value, { stream: true });
    }
    return JSON.parse(raw + decoder.decode()) as unknown;
  } finally {
    reader.releaseLock();
  }
}

export async function handleAdmin(
  request: Request,
  url: URL,
  services: AdminServices,
): Promise<Response> {
  const { secret, storage } = services;
  if (!secret || secret.length < 32 || !storage) return answer(503);
  // The admin page and its API are same-origin. Never grant CORS to these routes.
  const origin = request.headers.get('origin');
  if (origin && origin !== url.origin) return answer(403);
  const given = /^Bearer (.{1,256})$/.exec(request.headers.get('authorization') ?? '')?.[1] ?? '';
  if (!(await verifyWebhookSecret(given, secret))) return answer(401);

  const method = request.method;
  if (url.pathname === '/api/admin/report' && method === 'GET') {
    const from = url.searchParams.get('from') ?? '';
    const to = url.searchParams.get('to') ?? '';
    if (
      !PERIOD.test(from) ||
      !PERIOD.test(to) ||
      from > to ||
      !validDay(from.length === 7 ? from + '-01' : from) ||
      !validDay(to.length === 7 ? to + '-01' : to)
    )
      return answer(400);
    return json(await services.report(from, to));
  }
  if (url.pathname === '/api/admin/chat' && method === 'GET') {
    const history = services.chat();
    return history ? json(await history) : answer(503);
  }
  if (url.pathname === '/api/admin/templates' && method === 'GET') {
    return json(DAYS.map(({ day, name, task, reward }) => ({ day, name, task, reward })));
  }

  const config = url.pathname === '/api/admin/config';
  if (!config && url.pathname !== '/api/admin/devices') return answer(404);
  if (config && method === 'GET') {
    return json((await storage.read(CONFIG)) ?? { revision: 0, value: EMPTY_CONFIG });
  }
  if (method !== 'PUT' && (config || method !== 'POST')) return answer(405);
  try {
    const draft = (await body(request, MAX_BODY)) as {
      code?: unknown;
      revision?: number;
      value?: unknown;
    } | null;
    let key = CONFIG;
    if (!config) {
      if (typeof draft?.code !== 'string' || !DEVICE_CODE.test(draft.code)) return answer(400);
      key = profile(draft.code);
      if (method === 'POST') return json((await storage.read(key)) ?? { revision: 0, value: {} });
    }
    const revision = draft?.revision;
    if (typeof revision !== 'number' || !Number.isSafeInteger(revision) || revision < 0)
      return answer(400);
    const value = config ? readGameConfig(draft?.value) : readSettings(draft?.value);
    if (!value) return answer(400);
    const saved = await storage.write(key, revision, value);
    return saved ? json(saved) : answer(409);
  } catch (error) {
    if (error instanceof RangeError) return answer(413);
    if (error instanceof SyntaxError) return answer(400);
    throw error;
  }
}

export async function gameSettings(
  request: Request,
  origin: string,
  storage?: AdminStorage,
): Promise<Response> {
  const cors = { 'access-control-allow-origin': origin, vary: 'origin' };
  if (request.method === 'OPTIONS')
    return answer(204, {
      ...cors,
      'access-control-allow-methods': 'POST',
      'access-control-allow-headers': 'content-type',
    });
  if (request.method !== 'POST') return answer(405, cors);
  try {
    const input = (await body(request, 256)) as { code?: unknown } | null;
    const code = input?.code;
    if (code !== undefined && (typeof code !== 'string' || !DEVICE_CODE.test(code)))
      return answer(400, cors);
    const [config, settings] = await Promise.all([
      storage?.read(CONFIG),
      typeof code === 'string' ? storage?.read(profile(code)) : undefined,
    ]);
    return json({ config: config?.value ?? EMPTY_CONFIG, settings: settings?.value ?? {} }, cors);
  } catch (error) {
    if (error instanceof RangeError) return answer(413, cors);
    if (error instanceof SyntaxError) return answer(400, cors);
    throw error;
  }
}
