import { isTree, TREE_NAMES, type Kind } from './field-guide';

const KEY = 'bell.nature.trees';
const MAX_LENGTH = 160_000;
export interface Observation {
  photo: string;
  x: number;
  z: number;
  winter: boolean;
}
export type Album = Partial<Record<Kind, Observation>>;
export function readAlbum(raw: string | null): Album {
  const album: Album = {};
  try {
    for (const [id, row] of Object.entries(
      JSON.parse(raw ?? '{}') as Record<string, Observation>,
    )) {
      if (
        isTree(id) &&
        typeof row?.photo === 'string' &&
        row.photo.length <= MAX_LENGTH &&
        /^data:image\/(jpeg|webp);base64,[\w+/]+=*$/.test(row.photo) &&
        Number.isFinite(row.x) &&
        Number.isFinite(row.z) &&
        typeof row.winter === 'boolean'
      )
        album[id] = row;
    }
  } catch {
    /* Malformed local storage is not a reason to lose the quest. */
  }
  return album;
}
export function treeAlbum(storage: Storage | null) {
  const load = () => {
    try {
      return readAlbum(storage?.getItem(KEY) ?? null);
    } catch {
      return {};
    }
  };
  const album: Album = load();
  return {
    album,
    save(id: Kind, entry: Observation) {
      if (!Object.hasOwn(TREE_NAMES, id) || entry.photo.length > MAX_LENGTH) return false;
      Object.assign(album, load(), { [id]: entry });
      try {
        storage?.setItem(KEY, JSON.stringify(album));
        return !!storage;
      } catch {
        return false;
      }
    },
  };
}

/** Copy only the rendered scene (no HUD or DOM) before WebGL discards the frame. */
export function photograph(source: HTMLCanvasElement): string | null {
  const target = document.createElement('canvas');
  const ctx = target.getContext('2d');
  if (!ctx || !source.width || !source.height) return null;
  const scale = 384 / Math.max(source.width, source.height);
  target.width = Math.round(source.width * scale);
  target.height = Math.round(source.height * scale);
  try {
    ctx.drawImage(source, 0, 0, target.width, target.height);
    return target.toDataURL('image/jpeg', 0.82);
  } catch {
    return null;
  }
}
