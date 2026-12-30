// Joins the smoke of the chimneys to the pages of the town (render/city/smoke).
import { createSmokeLayer } from '../render/city/smoke/smoke-layer';
import type { PageCity } from './page-city';
import type { Session } from './session';

export function startSmoke(s: Session, city: PageCity): void {
  // `?zpOff=smoke`: winter without it, to measure what it costs.
  if (new URLSearchParams(location.search).get('zpOff')?.split(',').includes('smoke')) return;
  const smoke = createSmokeLayer(s.scene, city.renderer.context, city.quality, () => s.smoke);
  city.renderer.add(smoke);
  city.onTile((id, tile) => smoke.setTile(id, tile?.chimneys ?? null));
}
