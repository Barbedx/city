// The player's own body on foot.
import { climbTime } from '../render/avatars/climb-pose';
import { fallPose, placeBody } from '../camera/player-knockdown';
import { FOODS } from '../game/economy';
import { FIGHT_CLIPS } from '../net/protocol';
import { emoteByIndex } from '../net/emote-names';
import { createPlayerFigure } from '../render/avatars/player-figure';
import { DEFAULT_LOOK, type PlayerLook } from '../render/avatars/player-look';
import { createFoodProps } from '../render/food-props';
import { angle, metres, POSE, ratio, type ActorKind } from './kinds';

const HEIGHT_M = 1.6;
const FALL_S = 0.5;

/** 0 upright … 1 down, as the live knockdown goes. */
let fallen = 0;
let fallenAt = 0;

export const heroKind: ActorKind = {
  kind: 'hero',
  channels: [
    ...POSE,
    ratio('air'),
    metres('vy'),
    ratio('fallen'),
    angle('way'),
    ratio('climb'),
    ratio('meal'),
    metres('mealS'),
    ratio('swim'),
    ratio('hit'),
    metres('hitS'),
    angle('hitYaw'),
    ratio('rest'),
    metres('seatHeight'),
    ratio('dangling'),
    ratio('tuck'),
  ],
  capture(s, _around, add) {
    const now = performance.now();
    const passed = Math.min(0.2, (now - fallenAt) / 1000);
    fallenAt = now;
    fallen = s.impacts.kind() ? Math.min(1, fallen + passed / FALL_S) : 0;
    const state = s.onFoot() && !s.rides?.riding() && !s.buses?.aboard() ? s.current : null;
    if (!state) return;
    const meal = s.economy?.eating.view();
    const hit = s.playerCamera.fall();
    add('me/foot', JSON.stringify(s.look), [
      state.x,
      state.y,
      state.z,
      state.yaw,
      state.grounded ? 0 : 1,
      state.vy,
      fallen,
      state.yaw,
      s.walker?.climbing()
        ? climbTime(s.walker.get().y) + 1
        : (state.climb?.grip ?? 0) > 0.5
          ? climbTime(state.climb!.rise) + 1
          : 0,
      meal ? meal.index + 1 : 0,
      meal?.timeS ?? 0,
      state.swimming ? 1 : 0,
      hit ? (hit.clip === 'hit_front' ? 2 : 1) : 0,
      hit?.timeS ?? 0,
      hit?.yaw ?? 0,
      state.sitting?.share ?? 0,
      state.sitting?.height ?? 0,
      Number(!!state.sitting?.dangling),
      state.tuck ?? 0,
    ]);
  },
  hideLive(s) {
    s.playerCamera.setHidden(true);
    return () => s.playerCamera.setHidden(false);
  },
  async createStage(s) {
    return {
      puppet(info) {
        const body = createPlayerFigure(s.scene, 'replay-hero', HEIGHT_M);
        let look: PlayerLook = DEFAULT_LOOK;
        try {
          look = { ...DEFAULT_LOOK, ...(JSON.parse(info) as PlayerLook) };
        } catch {
          // The usual look stands in.
        }
        body.setLook(look);
        body.setVisible(true);
        let lastX = NaN;
        let lastZ = NaN;
        let ground = 0;
        let cuffed = false;
        let hidden = false;
        const props = createFoodProps(s.scene);
        return {
          apply(v, dt) {
            const cuffs = !!v.cuffed;
            if (cuffs !== cuffed) body.setCuffs((cuffed = cuffs));
            if (!!v.hidden !== hidden) body.setVisible(!(hidden = !!v.hidden));
            const roomAction =
              v.roomAction === FIGHT_CLIPS.length + 1
                ? 'hit_body'
                : FIGHT_CLIPS[(v.roomAction ?? 0) - 1];
            const feet = { x: v.x!, y: v.y!, z: v.z! };
            const moved = v.rider ? 0 : Math.hypot(feet.x - lastX, feet.z - lastZ) || 0;
            lastX = feet.x;
            lastZ = feet.z;
            if (!v.air || feet.y < ground) ground = feet.y;
            const way = { x: -Math.sin(v.way ?? v.yaw!), z: -Math.cos(v.way ?? v.yaw!) };
            const down = v.fallen ?? 0;
            const pose = fallPose(v.yaw!, down ? way : null, down);
            const hit = v.hit ? (Math.round(v.hit) > 1 ? 'hit_front' : 'hit_back') : null;
            if (hit) placeBody(body.root, feet, HEIGHT_M, v.hitYaw ?? v.yaw!, 0);
            else placeBody(body.root, feet, HEIGHT_M, pose.yaw, down, pose.backward);
            const step = { dt, metres: moved > 2 ? 0 : moved, airborne: !!v.air, windup: false };
            const meal = v.meal ? FOODS[Math.round(v.meal) - 1] : undefined;
            const speed = dt > 0 ? moved / dt : moved > 0 ? Infinity : 0;
            const emote = v.emote ? emoteByIndex(Math.round(v.emote)) : null;
            if (hit) body.hold({ clip: hit, timeS: v.hitS ?? 0 });
            else if (v.climb) body.hold({ clip: 'ladder_climb', timeS: Math.max(0, v.climb - 1) });
            else if (roomAction && !cuffed && !down)
              body.hold({ clip: roomAction, timeS: v.roomActionS ?? 0 });
            else if (v.seated) body.hold({ clip: 'sit_bench', timeS: 0 });
            else if (emote && speed <= 0.25) body.hold({ clip: emote, timeS: v.emoteS ?? 0 });
            else body.hold(meal ? { clip: meal.eating, timeS: v.mealS ?? 0 } : null);
            body.step(
              {
                ...step,
                sitting: v.rest
                  ? { share: v.rest, height: v.seatHeight ?? 0, dangling: !!v.dangling }
                  : null,
                tuck: v.tuck ?? 0,
                vy: v.vy ?? 0,
                swim: !!v.swim,
              },
              ground,
            );
            if (meal) props.show(meal, body, v.mealS ?? 0);
            else props.hide();
          },
          dispose() {
            props.dispose();
            body.dispose();
          },
        };
      },
      dispose() {},
    };
  },
};
