// Fetches and packs the library away from the main thread; answers once and is done.
import { addEquipment } from './equipment';
import { readTile } from '../page-source';
import { packLibrary } from './library-pack';
import type { LibraryJson, ThingLibrary } from './library-types';

export interface LibraryRequest {
  glbUrl: string;
  jsonUrl: string;
  equipmentUrls: string[];
}
export type LibraryReply = ThingLibrary | { error: string };

const port = self as unknown as {
  onmessage: ((event: MessageEvent<LibraryRequest>) => void) | null;
  postMessage(message: LibraryReply, transfer?: Transferable[]): void;
};

const get = async (url: string): Promise<Response> => {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  return response;
};

async function load({ glbUrl, jsonUrl, equipmentUrls }: LibraryRequest): Promise<ThingLibrary> {
  const [glb, json, machines] = await Promise.all([
    get(glbUrl).then(answer => answer.arrayBuffer()),
    get(jsonUrl).then(answer => answer.json() as Promise<LibraryJson>),
    Promise.all(
      equipmentUrls.map(async url => readTile(await (await get(url)).arrayBuffer(), true)),
    ).catch(error => {
      console.warn('street equipment', error);
      return [];
    }),
  ]);
  const source = readTile(glb);
  addEquipment(source, json, machines);
  return packLibrary(source, json);
}

port.onmessage = ({ data }) => {
  load(data).then(
    library => port.postMessage(library, [library.vertices, library.indices.buffer]),
    (error: unknown) =>
      port.postMessage({ error: error instanceof Error ? error.message : String(error) }),
  );
};
