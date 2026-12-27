// Display the value the game is actually going to use. As soon as a setting
// changes, both launch links must give the stored choice priority over the URL.
import { parseParams } from '../app/params';
import { loadSettings } from '../audio/settings';
import {
  createStoredSettings,
  type Binding,
  type SettingsPort,
} from '../ui/dashboard/settings-port';

export function launchSettings(
  storage: Storage | null,
  search: string,
  drop: (name: string) => void,
): SettingsPort {
  const saved = createStoredSettings(storage);
  const query = new URLSearchParams(search);
  const start = parseParams(search, '/drive', {
    quality: saved.quality.get(),
    weather: saved.weather.get(),
    time: saved.time.get(),
    season: saved.season.get(),
    camera: saved.camera.get(),
  });

  function choice<T>(name: string, setting: Binding<T>, initial: T): Binding<T> {
    let useInitial = query.has(name);
    return {
      get: () => (useInitial ? initial : setting.get()),
      set(value) {
        setting.set(value);
        useInitial = false;
        drop(name);
      },
    };
  }
  return {
    ...saved,
    quality: choice('quality', saved.quality, start.quality),
    weather: choice('weather', saved.weather, start.weather),
    season: choice('season', saved.season, start.season),
    camera: choice('camera', saved.camera, start.camera ?? saved.camera.get()),
    time: choice('time', saved.time, start.timeChoice),
    minimal: choice('minimal', saved.minimal, start.minimal ?? saved.minimal.get()),
    touch: choice('touch', saved.touch, start.touch),
    sound: choice('audio', saved.sound, !loadSettings(storage, search).muted),
  };
}
