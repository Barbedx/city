// The motion files as one set of clips for the whole page: everyday clips first, the rare moves once
// somebody is on the screen. No Babylon imports.
import { readPeopleFile } from './people-assets';
import { addMoves, parseClips, type PeopleClips } from './people-clips';

const parsed = new WeakMap<Uint8Array, PeopleClips>();
const moves = new WeakMap<PeopleClips, Promise<void>>();

/** The same object for everybody who asks. */
export async function loadClips(): Promise<PeopleClips> {
  const file = await readPeopleFile('clips.bin');
  let clips = parsed.get(file);
  if (!clips) parsed.set(file, (clips = parseClips(file)));
  return clips;
}

/** Adds the moves to `clips`; without them people only walk, wave and dance as before. */
export function loadMoves(clips: PeopleClips): Promise<void> {
  // A station can load while the player's download is in flight. Everyone
  // waits for the parse and append too, not just for the network response.
  const current = moves.get(clips);
  if (current) return current;
  const pending = readPeopleFile('moves.bin')
    .then(file => addMoves(clips, parseClips(file)))
    .catch(error => {
      moves.delete(clips);
      console.warn(`people moves: ${String(error)}`);
    });
  moves.set(clips, pending);
  return pending;
}
