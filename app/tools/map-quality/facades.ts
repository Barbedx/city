import { sha } from '../../../scripts/releases';
import { facadeCodes, SERVICE, SERVICE_STYLES } from '../../src/survey-facades';

// Match the export order before the drive streamer clips the edge of a package.
export function checkFacades(key: string, stamp: string, bytes: ArrayBuffer, faces: number[]) {
  if (sha(new Uint8Array(bytes)).slice(0, 16) !== stamp) throw Error(`Facade hash mismatch ${key}`);
  const codes = facadeCodes([['facades', bytes]])!;
  let count = 0;
  for (let i = 0; i < faces.length; i += 9) {
    if (faces[i + 1] === faces[i + 4] && faces[i + 1] === faces[i + 7]) continue;
    const code = codes[count];
    if (code === undefined || (count % 2 && codes[count - 1] !== code))
      throw Error(`Invalid facade pair ${key} at triangle ${i / 9}`);
    const floors = (code >> 4) & 63;
    if (floors === SERVICE) {
      if ((code & 7) >= SERVICE_STYLES) throw Error(`Invalid service style ${key}`);
    } else if (code && (!floors || floors > 60)) throw Error(`Invalid facade levels ${key}`);
    count++;
  }
  if (!count || count % 2 || count !== codes.length) throw Error(`Facade count mismatch ${key}`);
}
