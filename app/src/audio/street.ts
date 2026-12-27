// Continuous voices use the same master, ducking and lifetime tracking as one-shot effects.
import type { AudioEngine } from './engine';
import { engineProfile, recordingFor, recordingRate, type Recording } from './engine-recordings';
import { noiseBurst, tone, type Voice } from './synth';

const UPDATE_S = 0.06;
const RELEASE_S = 0.18;
const STOP_S = 0.42;
const SMOOTH_S = 0.045;
const UPSHIFT_MPS = [9, 16, 25, 36, 48];
const PULSE_HZ_PER_MPS = [15, 8.3, 5.3, 3.7, 2.8, 2.2];

type Mix = { hz: number; level: number; hiss: number; pan: number };
type Output = Pick<AudioEngine, 'play' | 'muted'> & Partial<Pick<AudioEngine, 'volume'>>;

// Extend the stop time while updates arrive. Pausing, leaving a vehicle or hiding the tab
// lets the sound fade out even if the game never gets another frame.
function voice(
  { ctx, out, noise, t }: Voice,
  sourceKind: 'engine' | 'noise' | 'tyres',
  profile?: ReturnType<typeof engineProfile>,
  clip?: Recording,
) {
  const motor = sourceKind === 'engine';
  const pan = ctx.createStereoPanner();
  const gate = ctx.createGain();
  gate.gain.value = 0;
  pan.connect(gate).connect(out);
  const rumble = ctx.createGain();
  const air = ctx.createGain();
  rumble.gain.value = air.gain.value = 0;
  rumble.connect(pan);
  air.connect(pan);
  const sources: AudioScheduledSourceNode[] = [];
  const filtered = (output: AudioNode, frequency: number, q: number) => {
    const source = ctx.createBufferSource();
    source.buffer = noise;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = frequency;
    filter.Q.value = q;
    source.connect(filter).connect(output);
    source.start(t, Math.random() * noise.duration);
    sources.push(source);
    return filter.frequency;
  };
  const wash = filtered(air, 900, 0.7);
  const pitch = profile?.pitch ?? 1;
  let sample: AudioBufferSourceNode | undefined;
  if (clip?.buffer) {
    sample = ctx.createBufferSource();
    sample.buffer = clip.buffer;
    sample.loop = true;
    sample.connect(rumble);
    sample.start(t);
    sources.push(sample);
  }
  const harmonics = sample ? [1] : motor ? (profile?.harmonics ?? [1, 2, 3, 5]) : [];
  const notes = harmonics.map(n => {
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    amp.gain.value = sample ? 0.09 : 1 / n;
    osc.connect(amp).connect(rumble);
    osc.start(t);
    sources.push(osc);
    return osc.frequency;
  });
  if (sourceKind === 'noise') filtered(rumble, 160, 1.2);
  let stop = Infinity;
  return (mix: Mix | null) => {
    const now = ctx.currentTime;
    if (now >= stop || ctx.state === 'closed') return false;
    // A clip that finished loading takes over on the next live tick, never in the fetch callback.
    if (!mix || (!sample && clip?.buffer)) {
      gate.gain.cancelScheduledValues(now);
      gate.gain.setTargetAtTime(0, now, SMOOTH_S);
      return false;
    }
    const ease = (param: AudioParam, next: number) => {
      param.setTargetAtTime(next, now, SMOOTH_S);
    };
    ease(pan.pan, mix.pan);
    ease(rumble.gain, mix.level * (sample ? 3.8 : 1));
    if (sample) ease(sample.playbackRate, recordingRate(mix.hz, pitch));
    ease(air.gain, mix.hiss);
    ease(wash, sourceKind === 'noise' ? mix.hz : 700 + mix.hz * 4);
    notes.forEach((note, i) => ease(note, mix.hz * harmonics[i]! * pitch));
    gate.gain.cancelScheduledValues(now);
    ease(gate.gain, 1);
    gate.gain.setTargetAtTime(0, now + RELEASE_S, SMOOTH_S);
    stop = now + STOP_S;
    for (const source of sources) source.stop(stop);
    return true;
  };
}

function layer(audio: Output, sound: string, motor = false) {
  let draw: ReturnType<typeof voice> | undefined;
  let active: string | undefined;
  return (mix: Mix, model?: string) => {
    if (audio.muted || audio.volume === 0) return;
    if (model === active && draw?.(mix)) return;
    if (model !== active) draw?.(null);
    audio.play({ sound }, v => {
      const kind = !motor ? 'noise' : mix.level > 0 ? 'engine' : 'tyres';
      const profile = kind === 'engine' ? engineProfile(model) : undefined;
      const clip = profile?.clip ? recordingFor(audio, v.ctx, profile.clip) : undefined;
      active = model;
      draw = voice(v, kind, profile, clip);
      draw(mix);
    });
  };
}

/** Four-stroke pulse rate. Approximate successive automatic ratios by road speed. */
export function engineHz(speed: number, mass: number, load: number): number {
  const pace = Math.abs(speed);
  let gear = 0;
  while (gear < UPSHIFT_MPS.length && speed > UPSHIFT_MPS[gear]!) gear++;
  const ratio = PULSE_HZ_PER_MPS[gear]!;
  const scale = Math.max(0.65, Math.min(1.12, Math.sqrt(1400 / mass)));
  return scale * Math.min(200, 28 + load * 12 + pace * ratio);
}

export function createMotorSound(audio: Output) {
  const engine = layer(audio, 'car-engine', true);
  const tyres = layer(audio, 'car-tyres');
  let wait = 0;
  return (
    dt: number,
    speed: number,
    throttle: number,
    mass: number,
    electric: boolean,
    model?: string,
  ) => {
    wait -= dt;
    if (wait > 0) return;
    wait = UPDATE_S;
    const pace = Math.abs(speed);
    const load = speed * throttle >= 0 ? Math.abs(throttle) : 0;
    if (!electric)
      engine(
        {
          hz: engineHz(speed, mass, load),
          level: 0.046 + 0.065 * load,
          hiss: 0.023 * load,
          pan: 0,
        },
        model,
      );
    const roll = Math.min(1, pace / 25);
    if (roll > 0.02)
      tyres({ hz: 480 + 1200 * roll, level: 0.23 * roll, hiss: 0.16 * roll, pan: 0 });
  };
}

export function playBump(audio: Output, speed: number) {
  audio.play({ sound: 'road-bump', gain: Math.min(1, speed / 14) }, v => {
    tone(v, { fromHz: 116, toHz: 43, gain: 0.23, seconds: 0.18 });
    noiseBurst(v, { filter: 'lowpass', fromHz: 850, toHz: 120, gain: 0.36, seconds: 0.14 });
  });
}

export function streetLayers(audio: Output) {
  return { city: layer(audio, 'city-ambience'), passing: layer(audio, 'passing-car', true) };
}
