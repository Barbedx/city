// These controls are usable even while the engine module is on the wire.
import {
  audioControlsShown,
  audioEnabledByUrl,
  loadSettings,
  saveSettings,
} from '../audio/settings';
import { loadPreferences, MOUSE_SPEED, savePreferences } from './preferences';
import type { SettingsPort } from './dashboard/settings-port';

type Quick = Pick<SettingsPort, 'volume' | 'sound' | 'mouseSpeed'>;
export function loadingOptions(parent: HTMLElement) {
  let storage: Storage | null = null;
  try {
    storage = localStorage;
  } catch {
    /* Session only. */
  }
  const search = location.search;
  const box = document.createElement('div');
  box.className = 'bell-load__options';
  parent.append(box);
  let live: Quick | undefined;
  const pending: Partial<Record<keyof Quick, number>> = {};
  function slider(
    title: string,
    min: number,
    max: number,
    step: number,
    value: number,
    change: (value: number) => void,
  ) {
    const label = document.createElement('label');
    const input = document.createElement('input');
    input.type = 'range';
    input.min = String(min);
    input.max = String(max);
    input.step = String(step);
    input.value = String(value);
    input.setAttribute('aria-label', title);
    const readout = document.createElement('span');
    const update = () => (readout.textContent = `${Math.round(input.valueAsNumber * 100)}%`);
    update();
    input.oninput = () => {
      update();
      change(input.valueAsNumber);
    };
    label.append(title, readout, input);
    box.append(label);
  }
  if (audioEnabledByUrl(search) && audioControlsShown(search)) {
    const audio = loadSettings(storage, search);
    slider('Гучність', 0, 1, 0.01, audio.muted ? 0 : audio.volume, volume => {
      if (live) {
        live.volume.set(volume);
        live.sound.set(volume > 0);
      } else {
        pending.volume = volume;
        saveSettings(storage, { volume, muted: volume === 0 });
      }
    });
  }
  if (!matchMedia('(pointer: coarse)').matches && location.pathname !== '/build') {
    slider(
      'Чутливість миші',
      MOUSE_SPEED.min,
      MOUSE_SPEED.max,
      MOUSE_SPEED.step,
      loadPreferences(storage).mouseSpeed,
      mouseSpeed => {
        if (live) live.mouseSpeed.set(mouseSpeed);
        else {
          pending.mouseSpeed = mouseSpeed;
          savePreferences(storage, { ...loadPreferences(storage), mouseSpeed });
        }
      },
    );
  }
  return (port: Quick) => {
    live = port;
    if (pending.volume !== undefined) {
      port.volume.set(pending.volume);
      port.sound.set(pending.volume > 0);
    }
    if (pending.mouseSpeed !== undefined) port.mouseSpeed.set(pending.mouseSpeed);
  };
}
