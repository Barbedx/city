import { boxFromPose } from '../drive/city-collision';
import { createPostArm } from '../inspection/arm';
import { newEncounter } from '../inspection/encounter';
import {
  local,
  offset,
  range,
  VAN_LENGTH_M,
  VAN_WIDTH_M,
  type Post,
  type Place,
} from '../inspection/roadside';
import { createPostModel } from '../render/inspection/post';
import type { Officer } from '../render/pedestrian-officers';
import type { Session } from './session';

const VAN_ID = 900_002;
const WALK_BACK_M = 9.6;
const SIDE_GAP_M = 0.17;

export function busy(s: Session, post: Post, player: Place) {
  let occupied = false;
  const { stop, kind } = post;
  const lead = range(stop, player);
  s.traffic?.forEachNearbyCar(stop.x, stop.z, lead + 6, ({ to }) => {
    if (occupied) return;
    const { side, ahead } = local(stop, to);
    if (
      range(post.van, to) < 4 ||
      (kind === 'gate' && Math.abs(side) < 1.65 && ahead <= 4 && ahead >= -lead + 2)
    )
      occupied = true;
  });
  return occupied;
}

export function install(s: Session, post: Post, officer: Officer) {
  const view = createPostModel(s.scene, post);
  const { van, stop } = post;
  const collision = s.collision!;
  collision.setSolid(VAN_ID, boxFromPose(van.x, van.z, van.yaw, VAN_LENGTH_M / 2, VAN_WIDTH_M / 2));
  // Keep the walk from the van to the window clear, even after the
  // arm lifts. This is a yield area for AI drivers, not a solid wall.
  s.postArea = {
    ...offset(van, 0, -WALK_BACK_M / 2),
    yaw: van.yaw,
    length: VAN_LENGTH_M + WALK_BACK_M,
    width: VAN_WIDTH_M + 2 * SIDE_GAP_M,
  };
  officer.place(post.guard.x, post.guard.z, post.guard.yaw);
  const arm = post.kind === 'gate' ? createPostArm(stop) : null;
  const apply = () => {
    const source = s.roadObstacles();
    s.traffic?.setObstacles(source);
    s.drive?.setObstacles(source);
  };
  if (arm) {
    s.postArm = arm;
    apply();
  }
  return {
    officer,
    view,
    post,
    arm,
    state: newEncounter(),
    collision,
    people: s.pedestrians,
    dropFrom: stop,
    served: false,
    hudIn: 0,
    clock: 0,
    retry: 0,
    dispose() {
      if (arm && arm === s.postArm) {
        s.postArm = null;
        apply();
      }
      s.postArea = null;
      collision.removeSolid(VAN_ID);
      officer.remove();
      view.dispose();
    },
  };
}
