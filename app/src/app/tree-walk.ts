import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { DECEMBER } from '../calendar/days-december';
import { clearView, inFrame, isTree, PHOTO_REACH_M, type Kind } from '../nature/field-guide';
import { photograph, treeAlbum } from '../nature/tree-album';
import type { StandingTree } from '../render/forest/forest-layer';
import { seasonNow } from '../season/state';
import type { HolidayUi } from '../ui/holiday-ui';
import { treeStudy } from '../ui/tree-study';
import type { Session } from './session';

const SUBJECTS = DECEMBER.flatMap(day => day.steps).filter(step => isTree(step.shape));
const REFRESH_MS = 130;
type Subject = StandingTree & { species: Kind };

/** Use the camera's current frame, not the heading of the walker or distance to a quest pin. */
function subject(s: Session): Subject | null {
  const camera = s.scene.activeCamera;
  const map = s.collision;
  const walker = s.walker;
  if (
    !s.standingTrees ||
    !camera ||
    !walker ||
    !map ||
    !s.onFoot() ||
    s.site ||
    s.replays?.playing ||
    walker.aloft() ||
    walker.riding()
  )
    return null;
  const from = walker.get();
  if (!from.grounded) return null;
  const matrix = s.scene.getTransformMatrix();
  const project = ({ x, y, z }: Vector3 | { x: number; y: number; z: number }) =>
    Vector3.Project(new Vector3(x, y, z), Matrix.IdentityReadOnly, matrix, camera.viewport);
  let best = Infinity,
    pick: Subject | null = null;
  for (const tree of s.standingTrees(from.x, from.z, PHOTO_REACH_M)) {
    const id = tree.species;
    if (!isTree(id) || Math.abs(tree.y - from.y) > 2.5) continue;
    const score = inFrame(tree, project);
    if (
      score >= best ||
      !clearView(from, tree, (x, z, r) => map.isClear(x, z, r) && !map.fenced(x, z, r))
    )
      continue;
    best = score;
    pick = { ...tree, species: id };
  }
  return pick;
}

export function treeWalk(s: Session, storage: Storage | null) {
  const book = treeAlbum(storage);
  let pending = false,
    next = 0,
    near = false;
  return {
    album: book.album,
    ready() {
      const now = performance.now();
      if (now >= next) {
        next = now + REFRESH_MS;
        near = !!subject(s);
      }
      return near;
    },
    take(ui: HolidayUi, onIdentified: (key: Kind) => void) {
      if (pending) return true;
      const target = subject(s);
      if (!target) return false;
      pending = true;
      s.scene.onAfterRenderObservable.addOnce(() => {
        pending = false;
        const tree = subject(s);
        if (
          !tree ||
          tree.species !== target.species ||
          tree.x !== target.x ||
          tree.z !== target.z ||
          s.keyboardOwned()
        )
          return;
        const photo = photograph(s.canvas);
        if (!photo) {
          ui.say('Не вдалося зробити фото. Спробуйте ще раз.');
          return;
        }
        const { species, x, z } = tree;
        const winter = seasonNow.winter;
        const step = SUBJECTS.find(step => step.shape === species)!;
        ui.flash();
        ui.show(
          step,
          () => {
            const saved = book.save(species, { photo, x, z, winter });
            ui.say('Знімок додано до фотоатласу · Сьогодні');
            onIdentified(species);
            if (!saved)
              ui.say(
                'Знімок доступний лише до виходу з гри. У браузері немає місця для збереження.',
              );
          },
          treeStudy(species, photo),
        );
      });
      return true;
    },
  };
}
