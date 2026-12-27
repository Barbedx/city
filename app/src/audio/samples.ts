import { publicUrl } from '../render/public-url';

export interface Recording {
  buffer?: AudioBuffer;
}

// A voice gets a temporary context wrapper. The output owns the decoded
// samples so street, pursuit and player voices share even an in-flight load.
const library = new WeakMap<object, Map<string, Recording>>();

export function sampleFor(output: object, ctx: AudioContext, path: string): Recording {
  let clips = library.get(output);
  if (!clips) {
    clips = new Map();
    library.set(output, clips);
  }
  const known = clips.get(path);
  if (known) return known;
  const clip: Recording = {};
  clips.set(path, clip);
  void fetch(publicUrl(path))
    .then(async response => {
      if (response.ok) clip.buffer = await ctx.decodeAudioData(await response.arrayBuffer());
    })
    .catch(() => {
      // Offline, corrupt or unsupported: keep the procedural fallback for this session.
    });
  return clip;
}
