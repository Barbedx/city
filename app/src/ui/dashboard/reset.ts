import { MUTED_KEY, VOLUME_KEY } from '../../audio/settings';
import { CAR_RADIO_STORAGE_KEY, CITY_RADIO_STORAGE_KEY } from '../../audio/radio-store';
import { changeSupportCode } from '../../operations/client';
import { DIAG_KEY } from '../diag-settings';
import { MINIMAL_KEY } from '../minimal-setting';
import { loadPreferences, PREFERENCES_KEY } from '../preferences';
import { TOUCH_KEY } from './settings-port';

// Only options, never saves, room invites, editor work or the player's statistics opt-out.
export function clearSettings(storage: Storage, url: URL): void {
  const { stats } = loadPreferences(storage);
  for (const key of [
    PREFERENCES_KEY,
    DIAG_KEY,
    TOUCH_KEY,
    MINIMAL_KEY,
    VOLUME_KEY,
    MUTED_KEY,
    CITY_RADIO_STORAGE_KEY,
    CAR_RADIO_STORAGE_KEY,
    'bell-layers',
    'bell-appearance',
    'bell-fly-hint-seen',
  ]) {
    storage.removeItem(key);
  }
  if (!stats) storage.setItem(PREFERENCES_KEY, JSON.stringify({ stats }));
  changeSupportCode(storage, false);
  for (const key of [
    'quality',
    'time',
    'weather',
    'season',
    'camera',
    'audio',
    'hud',
    'fps',
    'minimal',
    'touch',
    'gov',
    'zp',
    'webgpu',
  ])
    url.searchParams.delete(key);
}

export function resetSettings(): void {
  if (
    !confirm(
      'Скинути налаштування гри, звук, радіо, керування та зовнішність героя? Пристрій від’єднається від підтримки, гра перезапуститься. Гроші, завдання, фото й вибір щодо статистики збережуться.',
    )
  )
    return;
  try {
    const url = new URL(location.href);
    clearSettings(localStorage, url);
    location.replace(url.href);
  } catch {
    alert('Браузер не дозволив скинути налаштування.');
  }
}
