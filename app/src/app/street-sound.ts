import { engineHz, streetLayers } from '../audio/street';
import { isElectric } from '../drive/handling';
import type { Session } from './session';

const HEAR_M = 85;
const UPDATE_S = 0.09;
const PASS_M = 25;
const SOUND_MPS = 343;
const TELEPORT_MPS = 65;
const FULL_TRAFFIC_MPS = 12;

export function createStreetSound(s: Session) {
  const layers = streetLayers(s.audio);
  let wait = 0;
  return (dt: number) => {
    wait -= dt;
    if (wait > 0 || dt <= 0 || s.editor || s.heliActive || s.audio.muted) return;
    wait = UPDATE_S;
    const camera = s.scene.activeCamera;
    if (!camera || !s.traffic) return;
    const eye = camera.globalPosition;
    const right = camera.getWorldMatrix().m;
    const shelter = s.site ? 0.16 : s.driveActive ? 0.53 : 1;
    let traffic = 0,
      nearest = PASS_M;
    let pass = null as null | { hz: number; level: number; hiss: number; pan: number };
    s.traffic.forEachNearbyCar(eye.x, eye.z, HEAR_M, ({ from, to, wrecked, length, model }) => {
      if (wrecked) return;
      const dx = to.x - eye.x,
        dz = to.z - eye.z;
      const range = Math.max(1, Math.hypot(dx, dz, to.y - eye.y));
      if (range >= HEAR_M) return;
      const vx = (to.x - from.x) / dt,
        vz = (to.z - from.z) / dt;
      const speed = Math.hypot(vx, vz);
      if (speed > TELEPORT_MPS) return;
      traffic += (1 - range / HEAR_M) * (0.25 + Math.min(speed / FULL_TRAFFIC_MPS, 1));
      if (range >= nearest || speed < 0.5) return;
      nearest = range;
      const gain = shelter * (1 - range / PASS_M) ** 2;
      const radial = (dx * vx + dz * vz) / range;
      pass = {
        hz: (engineHz(speed, length > 5 ? 2500 : 1300, 0.3) * SOUND_MPS) / (SOUND_MPS + radial),
        level: isElectric(model) ? 0 : 0.064 * gain,
        hiss: 0.23 * gain * Math.min(1, speed / FULL_TRAFFIC_MPS),
        pan: Math.max(-1, Math.min(1, (dx * right[0]! + dz * right[2]!) / range)),
      };
    });
    const altitude = eye.y - (s.surfaceIndex.heightAt(eye.x, eye.z) ?? eye.y);
    const level =
      shelter *
      Math.min(1, 25 / Math.max(1, altitude)) *
      ((s.params.time === 'night' ? 0.12 : 0.28) + Math.min(0.72, traffic / 6));
    layers.city({ hz: 880, level: 0.21 * level, hiss: 0.065 * level, pan: 0 });
    if (pass) layers.passing(pass);
  };
}
