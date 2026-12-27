import { expect, test } from 'bun:test';
import { receiveCars } from '../../src/render/cars/car-delivery';
import type { PackedCar } from '../../src/render/cars/car-pack';
import type { CarsReply, CarsRequest } from '../../src/render/cars/car-worker';

const request: CarsRequest = { orders: [], pictureSide: 512, finest: 1, highDetail: false };
function fixture(fail: 'model' | 'finish' | null = null) {
  const abort = new AbortController();
  const events: string[] = [];
  const image = (name: string) =>
    ({
      close() {
        events.push('close ' + name);
      },
    }) as ImageBitmap;
  const worker = {
    postMessage: () => events.push('start'),
    terminate: () => events.push('stop'),
  } as unknown as Worker;
  const send = (data: CarsReply) =>
    worker.onmessage!.call(worker, { data } as MessageEvent<CarsReply>);
  const loading = receiveCars(worker, request, abort.signal, {
    car(model) {
      events.push('got ' + model.id);
      if (fail === 'model') throw Error('model upload');
    },
    finish() {
      if (fail === 'finish') throw Error('traffic upload');
      events.push('done');
    },
    onProblem: text => events.push(text),
  });
  const model = () =>
    send({ id: 'jetta', packed: { id: 'jetta' } as PackedCar, picture: image('jetta') });
  const panels = () => send({ plates: image('plates'), panels: image('panels') });
  return { events, send, model, panels, loading, abort, worker };
}
test('only completed batches transfer the pictures to the sheet', async () => {
  const { send, loading, model, events, panels, abort } = fixture();
  model();
  send({ id: 'broken', error: 'missing' });
  panels();
  send({ done: true });
  const images = await loading;
  abort.abort();
  expect(images.map(entry => entry.id)).toEqual(['jetta', 'plates', 'panels']);
  expect(events).toEqual(['start', 'got jetta', 'car broken: missing', 'done', 'stop']);
});
test.each(['abort', 'worker', 'model', 'finish'] as const)(
  'release partial car batches and settle on %s',
  async failure => {
    const { worker, loading, model, events, abort, send, panels } = fixture(
      failure === 'model' || failure === 'finish' ? failure : null,
    );
    model();
    if (failure === 'abort') abort.abort();
    if (failure === 'worker') worker.onmessageerror!.call(worker, {} as MessageEvent);
    if (failure === 'finish') {
      panels();
      send({ done: true });
    }
    await expect(loading).rejects.toBeDefined();
    expect(events).toEqual([
      'start',
      'got jetta',
      'close jetta',
      ...(failure === 'finish' ? ['close plates', 'close panels'] : []),
      'stop',
    ]);
  },
);

test('a reply already being dispatched closes its images even after termination', async () => {
  const { abort, events, loading, model, panels } = fixture();
  abort.abort();
  await expect(loading).rejects.toBeDefined();
  model();
  panels();
  expect(events).toEqual(['start', 'stop', 'close jetta', 'close plates', 'close panels']);
});
