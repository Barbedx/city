import { publicUrl } from '../render/public-url';

// See public/assets/engines/CREDITS.txt for the recorded variants and family substitutes.
// The shifting and pitch curves are game tuning, not measured engine specifications.
interface EngineProfile {
  clip?: string;
  pitch: number;
  harmonics?: number[];
}

const engines = new Map<string, EngineProfile>([
  ['jetta', { clip: 'jetta', pitch: 0.88 }],
  ['jimny', { clip: 'jimny', pitch: 1 }],
  ['octavia', { clip: 'octavia', pitch: 1 }],
  ['octavia-combi', { clip: 'octavia', pitch: 0.94 }],
  ['passat-b3', { clip: 'passat', pitch: 0.93 }],
  ['vaz2101', { clip: 'vaz2101', pitch: 0.87 }],
  ['vaz2104', { clip: 'lada1500', pitch: 1.04 }],
  ['vaz2107', { clip: 'lada1500', pitch: 1.12 }],
  ['samara', { pitch: 1.08, harmonics: [1, 2, 4, 6] }],
  ['tavria', { pitch: 1.15, harmonics: [1, 3, 5, 7] }],
  ['nexia', { clip: 'lanos', pitch: 0.96, harmonics: [1, 2, 3, 4] }],
  ['gazelle', { pitch: 0.92, harmonics: [1, 2, 3, 6] }],
  ['bogdan', { clip: 'isuzu-4hk1', pitch: 1.04, harmonics: [1, 1.5, 2, 3] }],
  ['police-duster', { clip: 'duster', pitch: 1.02, harmonics: [1, 3, 4, 5] }],
  ['police-corolla', { clip: 'corolla', pitch: 0.98, harmonics: [1, 2, 4, 5] }],
  ['route-bus-city', { clip: 'bus-city', pitch: 1.31, harmonics: [1, 1.5, 2, 3] }],
  ['route-bus-intercity', { clip: 'bus-coach', pitch: 1.24, harmonics: [1, 1.5, 2, 3] }],
]);

export const engineProfile = (model: string | undefined) => engines.get(model ?? '');

export interface Recording {
  buffer?: AudioBuffer;
}

// A voice gets a temporary context wrapper. The output owns the decoded
// samples so street, pursuit and player voices share even an in-flight load.
const library = new WeakMap<object, Map<string, Recording>>();

export function recordingFor(output: object, ctx: AudioContext, name: string): Recording {
  let clips = library.get(output);
  if (!clips) {
    clips = new Map();
    library.set(output, clips);
  }
  const known = clips.get(name);
  if (known) return known;
  const clip: Recording = {};
  clips.set(name, clip);
  void fetch(publicUrl(`/assets/engines/${name}.wav`))
    .then(async response => {
      if (response.ok) clip.buffer = await ctx.decodeAudioData(await response.arrayBuffer());
    })
    .catch(() => {
      // Offline, corrupt or unsupported: keep the procedural motor for this session.
    });
  return clip;
}

/** Limit the pitch shift of the recorded mechanical noise. The low pulse follows full RPM. */
export const recordingRate = (hz: number, pitch: number) => pitch * Math.sqrt(hz / 32);
