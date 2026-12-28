// The cinema's ties to the running game: its sound, the snack bar's money and the player's body.
import type { CityCollision } from '../drive/city-collision';
import { createProgrammePanel } from '../ui/box-office';
import { createBoxOffice } from '../site/cinema/show';
import { createCinemaSite } from '../site/cinema/site';
import type { Session } from './session';

/** Game sounds during the film, share of their level. */
const DUCKED = 0.2;
/** A move onto the seat reads as a step for a moment; the pose comes after it, ms. */
const SETTLE_MS = 250;

export function createCinema(s: Session, collision: CityCollision): void {
  let settle: ReturnType<typeof setTimeout> | undefined;
  let seated = false;
  let storage: Storage | null = null;
  try {
    storage = localStorage;
  } catch {
    /* Tickets stay in memory. */
  }
  const office = createBoxOffice(s.operations, storage, price => s.economy?.ticket(price) ?? false);
  const bill = createProgrammePanel(office, open => s.setKeyboardOwner('cinema', open));
  const cinema = createCinemaSite({
    scene: s.scene,
    office,
    openOffice: bill.open,
    endShow() {
      s.economy?.say('Сеанс завершено. Наступний квиток — у касі.');
    },
    groundAt: (x, z) => collision.heightAt(x, z),
    isActive: () => s.site !== null && s.site === s.cinema,
    quality: () => s.quality.get(),
    setTownPaused(paused) {
      if (!paused) bill.close();
      s.city?.renderer.setPaused(paused);
    },
    setCameraClip: clip => s.playerCamera.setClip(clip),
    addSolid: box => collision.addSolid(box),
    sound: {
      volume: () => s.audio.volume,
      muted: () => s.audio.muted || s.audio.worldMuted,
      duck: on => s.audio.setDuck(on ? DUCKED : 1),
    },
    covered: () => s.keyboardOwned() || !!s.replays?.playing,
    openShop: () => s.economy?.openShop(),
    pose(on) {
      clearTimeout(settle);
      if (!on && !seated) return;
      seated = on;
      s.emotes?.stop();
      s.playerCamera.body.stop();
      if (on)
        settle = setTimeout(() => s.playerCamera.body.act('sit_bench', { hold: true }), SETTLE_MS);
    },
    look: (yaw, pitch) => s.input.setLook(yaw, pitch),
  });
  s.playerCamera.body.preload();
  s.cinema = cinema;
  s.onDispose(() => {
    clearTimeout(settle);
    bill.dispose();
    cinema.dispose();
    if (s.cinema === cinema) s.cinema = null;
  });
}
