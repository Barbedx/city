// Passers-by and officers around the player, drawn by a second small crowd of their own.
import { MeshoptDecoder } from 'meshoptimizer/decoder';
import { parseCrowd } from '../render/avatars/crowd-data';
import { createCrowdRenderer } from '../render/avatars/crowd-renderer';
import { createCrowdRowPool } from '../render/avatars/crowd-rows';
import { readPeopleFile } from '../render/avatars/people-assets';
import { loadClips, loadMoves } from '../render/avatars/people-motion';
import { createFigure, listFigure, poseFigure, type Figure } from '../render/pedestrian-figure';
import type { SimPed } from '../render/pedestrian-sim';
import { angle, metres, NEAR_M, POSE, ratio, type ActorKind } from './kinds';

const MOST = 24;
const ROWS = MOST * 2 + 16;
const STANDING = -1;

export const peopleKind: ActorKind = {
  kind: 'person',
  channels: [
    ...POSE,
    metres('walked'),
    metres('down'),
    angle('way'),
    ratio('run'),
    ratio('rest'),
    metres('seatHeight'),
    ratio('dangling'),
    ratio('tuck'),
  ],
  capture(s, around, add) {
    const near: { ped: SimPed; far: number }[] = [];
    for (const ped of s.pedestrians?.people() ?? []) {
      const far = Math.hypot(ped.x - around.x, ped.z - around.z);
      if (far < NEAR_M) near.push({ ped, far });
    }
    near.sort((a, b) => a.far - b.far);
    for (const { ped } of near.slice(0, MOST)) {
      const { id, variantId, look, officer, medic, running } = ped;
      add(`${id}`, JSON.stringify({ id, variantId, look, officer, medic, running }), [
        ped.x,
        ped.y,
        ped.z,
        ped.yaw,
        ped.distanceWalked,
        ped.knock ? ped.knock.elapsedS : STANDING,
        ped.knock ? Math.atan2(ped.knock.dirX, ped.knock.dirZ) : 0,
        running || ped.hurryS > 0 ? 1 : 0,
        ped.sitting?.share ?? 0,
        ped.sitting?.height ?? 0,
        Number(!!ped.sitting?.dangling),
        ped.tuck ?? 0,
      ]);
    }
  },
  hideLive(s) {
    s.pedestrians?.hide();
    // The next live step draws them again by itself.
    return () => undefined;
  },
  async createStage(s) {
    const [data, clips] = await Promise.all([
      readPeopleFile('crowd/crowd.bin').then(file => parseCrowd(file, MeshoptDecoder)),
      loadClips(),
    ]);
    void loadMoves(clips);
    const renderer = createCrowdRenderer(s.scene, data, { name: 'ped-crowd-replay', rows: ROWS });
    renderer.shadows.setSun(s.lighting.sun.direction, s.params.time === 'day' ? 1 : 0.4);
    const rows = createCrowdRowPool(ROWS);
    const people = new Set<{ ped: SimPed; figure: Figure }>();
    let timeS = 0;
    let lastRow = -1;
    return {
      puppet(info) {
        if (rows.free() < 2) return null;
        const known = JSON.parse(info) as Pick<
          SimPed,
          'id' | 'variantId' | 'look' | 'officer' | 'medic' | 'running'
        >;
        const mood = { hopS: 99, waveS: 0, company: null, partner: 0, gazing: false };
        const ped = {
          ...known,
          ...{ x: 0, y: 0, z: 0, yaw: 0, distanceWalked: 0, timeOffset: known.id % 7 },
          ...{ walking: false, knock: null, deed: null, hurryS: 0, guest: false, mood },
        } as unknown as SimPed;
        let entry: { ped: SimPed; figure: Figure } | null = null;
        return {
          apply(v, dt) {
            const walked = v.walked ?? 0;
            ped.walking = entry !== null && walked - ped.distanceWalked > 0.005;
            Object.assign(ped, { x: v.x, y: v.y, z: v.z, yaw: v.yaw });
            ped.distanceWalked = walked;
            ped.sitting = v.rest
              ? { share: v.rest, height: v.seatHeight ?? 0, dangling: !!v.dangling }
              : null;
            ped.tuck = v.tuck ?? 0;
            ped.hurryS = v.run ? 1 : 0;
            const down = v.down ?? STANDING;
            ped.knock =
              down < 0
                ? null
                : { elapsedS: down, dirX: Math.sin(v.way ?? 0), dirZ: Math.cos(v.way ?? 0) };
            if (!entry) {
              const figure = createFigure(ped, data, clips, renderer, rows.take, false, false);
              entry = { ped, figure };
              figure.wanted = 1;
              people.add(entry);
              lastRow = Math.max(lastRow, figure.row, figure.pet?.row ?? 0);
            }
            poseFigure(
              entry.figure,
              ped,
              renderer,
              s.scene.activeCamera!.globalPosition.y,
              timeS,
              dt,
            );
          },
          dispose() {
            if (!entry) return;
            const { row, pet } = entry.figure;
            for (const at of pet ? [row, pet.row] : [row]) {
              rows.retire(at);
              renderer.setGround(at, 0, 0, 0, 0);
            }
            people.delete(entry);
            entry = null;
          },
        };
      },
      frame(dt) {
        timeS += dt;
        renderer.uploadRows(0, lastRow + 1);
        renderer.shadows.setRows(lastRow + 1);
        renderer.shadows.setEye(s.scene.activeCamera!.globalPosition);
        renderer.beginList();
        for (const { figure } of people) listFigure(figure, data, renderer);
        renderer.endList();
        rows.release();
      },
      reset() {
        rows.release();
        timeS = 0;
        lastRow = -1;
      },
      dispose: () => renderer.dispose(),
    };
  },
};
