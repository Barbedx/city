// The realistic car on its tyres: two axles, each with a slip angle, a grip that peaks and then
// falls, and one budget for braking, pulling and cornering. Nothing here limits the turning by
// speed: past the peak the nose runs wide or the tail comes round. Pure numbers.
import { driveAcceleration, type RealCar } from './realistic';
import type { VehicleInput, VehicleState } from './vehicle-dynamics';

const G = 9.81;
/** Longest inner step, s: 30 and 144 frames per second integrate the same motion. */
const TYRE_STEP_S = 1 / 240;

/** Shape of the grip curve: a tyre far past its peak keeps sin(C·π/2) ≈ 85 % of the grip. */
const CURVE_C = 1.35;
const CURVE_B = Math.tan(Math.PI / (2 * CURVE_C));

/** Height of the centre of mass, m, and how fast the springs pass the weight over, 1/s. */
const MASS_HEIGHT_M = 0.55;
const TRANSFER_PER_S = 14;
/** Yaw inertia as a share of mass × front arm × rear arm. */
const INERTIA_SHARE = 0.85;

/** Share of an axle's grip the pedals may take. The rest stays for the turn, so S helps the nose in. */
const BRAKE_FRONT = 0.6;
const BRAKE_REAR = 0.35;
const DRIVE_SHARE: Readonly<Record<RealCar['drive'], number>> = { fwd: 0.45, rwd: 0.6, awd: 0.45 };
/** A driver eases the gas while the front tyres are busy turning: share of the pull given up. */
const EASE_GAS = 0.85;
/** Slip of the front tyres, in peaks, where the easing begins. */
const EASE_SLIP = 0.8;
/** Slower than the first speed the gas stays whole, so that a tight turn never bogs down. */
const EASE_FROM_MPS = 4;
const EASE_FULL_MPS = 8;
/**
 * Extra cornering grip in town, so that a crossing fits a key; gone at the second speed and in a
 * slide, which stays long and slow to catch.
 */
const TOWN_GRIP = 1.6;
const TOWN_MPS = 12;
const OPEN_ROAD_MPS = 25;
/**
 * Rain or snow and the gas on the floor: the driven rear wheels spin up while the wheel is held in
 * a turn, and the tail steps out. They stay so as long as the driver works the slide with the gas
 * down and the wheel either way; lifting, or letting go of the wheel, lets them bite again.
 */
const FLOORED = 0.98;
const SPIN_STEER = 0.5;
const SPIN_FROM_MPS = 5;
/** Long enough for a key to take a town crossing on the gas before the tail has gone. */
const SPIN_AFTER_S = 1.1;
/** A slide already there takes the gas back this many times sooner: short corrections hold it. */
const SPIN_AGAIN = 4;
const SPIN_CENTRED_PER_S = 0.8;
const SPIN_LIFTED_PER_S = 6;
/** How far the season's tyres part cornering from pulling where the road counts as fully slick. */
const SLICK_CORNER = 0.35;
/** A spinning tyre holds this much worse than the share of the pull alone would say. */
const SPIN_LOSS = 1.6;
/** Rear slip, in peaks, where the spinning no longer costs more: the slide finds its angle. */
const SPIN_HOLDS = 5;
/** Locked rear wheels rub instead of rolling. */
const LOCKED_GRIP = 0.8;

/** Below the first speed the wheels simply roll along their arc, above the second only tyres act. */
const ROLL_MPS = 1.5;
const TYRES_MPS = 4;
const ROLL_PER_S = 22;
const REST_MPS = 1e-3;

/** Seconds a key needs to turn the wheel for the tightest arc and a little more: in town, on the open road. */
const TO_GRIP_S = 0.17;
const TO_GRIP_OPEN_S = 0.34;
const EXTRA_ARC = 1.5;
const EXTRA_RAD = 0.03;
/** The hands feel the wheel go light and stop there: slip of the front tyres, in peaks. */
const LIGHT_WHEEL = 1.5;
const FASTEST_STEER = 3.2;
const CENTRING = 2;
/** Backwards the steered axle trails: share of the tightest arc that keeps it from swinging out. */
const REVERSE_ARC = 0.7;
/** How far the wheels follow a tail that steps out: freely, and against a key held into the turn. */
const CATCH_SHARE = 0.7;
const CATCH_HELD = 0.45;
const CATCH_RAD_PER_S = 2.6;
/**
 * A light stability control: turning lost past the grip of the tail, 1/s. It steps back for a
 * driver who wants the slide, with the handbrake or with gas and the wheel into the turn.
 */
const STEADY_PER_S = 4;
const STEADY_POWERED_PER_S = 2;

/** Rear slip, in peaks, where a slide begins to show and where it is a full drift. */
const SLIDE_FROM = 1.3;
const SLIDE_FULL = 3;
const SLIDE_PER_S = 7;

const clamp = (v: number, lo: number, hi: number): number => Math.min(Math.max(v, lo), hi);

/** Share of the grip at a slip angle given in peaks: 1 at the peak, less on either side. */
export const tyreCurve = (peaks: number): number => Math.sin(CURVE_C * Math.atan(CURVE_B * peaks));

/**
 * The driver's hands. A key asks for the full lock and gets it at parking speed; faster, the wheel
 * turns until the front tyres begin to run wide. When the tail steps out the wheels go after it,
 * like the castor of a real front axle, so letting go of the keys catches most slides.
 */
function steerWheels(
  s: VehicleState,
  steer: number,
  car: RealCar,
  grip: number,
  open: number,
  dt: number,
): void {
  const { speed, slip, yawRate } = s;
  const arc = Math.atan((car.wheelbase * car.lateral) / Math.max(speed * speed, 1));
  const back = speed < 0;
  const useful = Math.min(car.lock, back ? arc * REVERSE_ARC * grip : arc + car.frontPeak);
  const ask = Math.abs(steer);
  // The first part of a stick's travel covers the useful angles, its end the whole lock.
  let target = Math.sign(steer) * (useful * ask + (back ? 0 : (car.lock - useful) * ask ** 6));
  let stepped = 0;
  if (speed > TYRES_MPS) {
    // Where the front axle travels; the wheels cannot hold much more than the peak past it.
    const travel = Math.atan2(slip - yawRate * car.front, speed);
    const past = LIGHT_WHEEL * car.frontPeak;
    const out = Math.atan2(slip + yawRate * car.rear, speed);
    stepped = Math.sign(out) * Math.max(0, Math.abs(out) - car.rearPeak);
    stepped *= steer * out < 0 ? CATCH_HELD : CATCH_SHARE;
    target = clamp(target + stepped, Math.min(travel - past, 0), Math.max(travel + past, 0));
  }
  target = clamp(target, -car.lock, car.lock);

  const wheel = s.steer * car.lock;
  let rate = Math.min(
    FASTEST_STEER,
    (arc * EXTRA_ARC + EXTRA_RAD) / (TO_GRIP_S + (TO_GRIP_OPEN_S - TO_GRIP_S) * open),
  );
  if (target * wheel <= 0 || Math.abs(target) < Math.abs(wheel)) rate *= CENTRING;
  // Only as far as the castor takes them; the rest of a countersteer is the driver's own.
  if (stepped * (target - wheel) > 0 && stepped * (stepped - wheel) > 0)
    rate = Math.max(rate, CATCH_RAD_PER_S);
  s.steer = (wheel + clamp(target - wheel, -rate * dt, rate * dt)) / car.lock;
}

/** What the engine asks of the driven rear tyres past their pull on this road; 0 = they bite. */
function spinUp(
  s: VehicleState,
  { throttle, steer, handbrake, traction }: VehicleInput,
  car: RealCar,
  pulling: boolean,
  dt: number,
): number {
  if (car.drive !== 'rwd') return 0;
  const slick = Math.min(1, ((traction?.corner ?? 1) - 1) / SLICK_CORNER);
  const floored = pulling && slick > 0 && throttle >= FLOORED && !handbrake;
  const held = Math.abs(steer) >= SPIN_STEER && s.speed > SPIN_FROM_MPS;
  if (!floored) s.spin = Math.max(0, s.spin - SPIN_LIFTED_PER_S * dt);
  else if (held && (steer * s.steer > 0 || s.slide > 0))
    s.spin = Math.min(slick, s.spin + (dt * (1 + (SPIN_AGAIN - 1) * s.slide)) / SPIN_AFTER_S);
  else s.spin = Math.max(0, s.spin - SPIN_CENTRED_PER_S * dt);
  if (s.spin === 0 || !traction) return 0;
  const bite = car.lateral * traction.grip * (car.front / car.wheelbase);
  const asked = Math.max(0, driveAcceleration(car, s.speed, 1, 1));
  return (s.spin ** 3 * SPIN_LOSS * asked) / bite;
}

/**
 * One step after the engine and the brakes have changed `s.speed` by `gained`. `grip`: share of
 * the dry grip left by the ground; `rolling`: speed the wheels roll at against a wall, else 0.
 */
export function stepTyres(
  s: VehicleState,
  input: VehicleInput,
  car: RealCar,
  gained: number,
  grip: number,
  rolling: number,
  dt: number,
): void {
  const parts = Math.max(1, Math.ceil(dt / TYRE_STEP_S - 1e-6));
  const h = dt / parts;
  const pull = gained / dt;
  const locked = input.handbrake;
  const open = clamp((Math.abs(s.speed) - TOWN_MPS) / (OPEN_ROAD_MPS - TOWN_MPS), 0, 1);
  const town = 1 + (TOWN_GRIP - 1) * (1 - open) * (locked ? 0 : 1 - s.slide);
  const mu = (car.lateral / G) * grip * town;
  const eased = clamp((Math.abs(s.speed) - EASE_FROM_MPS) / (EASE_FULL_MPS - EASE_FROM_MPS), 0, 1);
  // The state belongs to the middle of the car, the forces to its centre of mass.
  const offset = car.wheelbase / 2 - car.front;
  s.slip -= s.yawRate * offset;

  // Pedals first: what they take of the friction circle is lost for the turn.
  let frontUse = 0;
  let rearUse = 0;
  const pedal = input.throttle || (input.nitro ? 1 : 0);
  if (pull * s.speed < 0 && (pedal * s.speed < 0 || (pedal < 0 && !s.reversing))) {
    const used = Math.abs(pull) / Math.max(car.brake * (input.traction?.brake ?? 1), mu * G);
    frontUse = Math.min(used, 1) * BRAKE_FRONT;
    rearUse = Math.min(used, 1) * BRAKE_REAR;
  }
  // Soft ground also slows the car, but that is neither the engine nor the brake.
  const pulls = frontUse === 0 ? Math.max(0, pull * Math.sign(pedal)) : 0;
  const spun = spinUp(s, input, car, pulls > 0, dt);
  const shift = clamp(pull, -mu * G, mu * G);

  for (let i = 0; i < parts; i++) {
    steerWheels(s, input.steer, car, grip, open, h);
    s.load += (shift - s.load) * (1 - Math.exp(-TRANSFER_PER_S * h));
    const moved = (s.load * MASS_HEIGHT_M) / car.wheelbase;
    const front = mu * Math.max((G * car.rear) / car.wheelbase - moved, 0.1);
    const rear = mu * Math.max((G * car.front) / car.wheelbase + moved, 0.1);
    let frontTook = frontUse;
    let rearTook = rearUse;
    if (pulls > 0) {
      const most = DRIVE_SHARE[car.drive];
      if (car.drive === 'fwd') frontTook = Math.min(most, pulls / front);
      else if (car.drive === 'rwd') rearTook = Math.min(most, pulls / rear);
      else frontTook = rearTook = Math.min(most, pulls / (front + rear));
    }

    const wheel = s.steer * car.lock;
    const cos = Math.cos(wheel);
    const sin = Math.sin(wheel);
    const u = s.speed;
    const vFront = s.slip - s.yawRate * car.front;
    const vRear = s.slip + s.yawRate * car.rear;
    // Slip of each axle: how far its travel points away from where its wheels roll.
    const frontSlip = Math.atan2(u * sin - vFront * cos, Math.abs(u * cos + vFront * sin));
    const rearSlip = Math.atan2(-vRear, Math.abs(u));
    const pace = Math.hypot(u, s.slip);
    const t = clamp((pace - ROLL_MPS) / (TYRES_MPS - ROLL_MPS), 0, 1);
    const live = t * t * (3 - 2 * t);

    const side = front * Math.sqrt(1 - frontTook ** 2) * tyreCurve(frontSlip / car.frontPeak);
    const past = Math.abs(rearSlip) / car.rearPeak;
    let left = Math.sqrt(1 - rearTook ** 2);
    if (spun > 0) {
      const wild = Math.max(0, 1 - (past / SPIN_HOLDS) ** 2);
      left *= 1 + (1 / Math.hypot(1, spun) - 1) * wild;
    }
    let tail = rear * left * tyreCurve(rearSlip / car.rearPeak);
    let along = -side * sin * live;
    if (pulls > 0) {
      const busy = clamp((Math.abs(frontSlip) / car.frontPeak - EASE_SLIP) / (1 - EASE_SLIP), 0, 1);
      // Ease the signed pull: taking away reverse thrust adds to longitudinal speed.
      along -= pull * EASE_GAS * busy * (1 - Math.max(s.slide, s.spin ** 3)) * eased;
    }
    if (locked) {
      // A locked wheel only rubs: its whole grip points against its own travel.
      const rub = ((rear / town) * LOCKED_GRIP) / Math.max(Math.hypot(u, vRear), 0.5);
      tail = -vRear * rub;
      along -= clamp(u * rub, -Math.abs(u) / h, Math.abs(u) / h);
    }
    const nose = side * cos;
    s.speed += along * h;
    s.slip += (nose + tail) * live * h;
    s.yawRate -=
      ((car.front * nose - car.rear * tail) / (INERTIA_SHARE * car.front * car.rear)) * live * h;

    if (!locked && past > 1) {
      const wants = input.throttle > 0 && input.steer * vRear < 0;
      const steady = wants ? STEADY_POWERED_PER_S : STEADY_PER_S;
      s.yawRate *= Math.exp(-steady * Math.min(past - 1, 2) * h);
    }
    if (live < 1) {
      const settle = 1 - Math.exp(-ROLL_PER_S * (1 - live) * h);
      const turning = (-(rolling || u) * Math.tan(wheel)) / car.wheelbase;
      s.yawRate += (turning - s.yawRate) * settle;
      const still = (-turning * car.rear * Math.min(1, Math.abs(u)) - s.slip) * settle;
      const most = Math.max(mu * G, 1) * h;
      s.slip += clamp(still, -most, most);
    }

    const sliding = clamp((past - SLIDE_FROM) / (SLIDE_FULL - SLIDE_FROM), 0, 1) * live;
    s.slide += clamp(sliding - s.slide, -SLIDE_PER_S * h, SLIDE_PER_S * h);
    s.plough = clamp((Math.abs(frontSlip) / car.frontPeak - 1.1) / 1.5, 0, 1) * open;

    // The body turns, the momentum does not.
    const turn = s.yawRate * h;
    const c = Math.cos(turn);
    const d = Math.sin(turn);
    const ahead = s.speed * c - s.slip * d;
    s.slip = s.slip * c + s.speed * d;
    s.speed = ahead;
    s.yaw += turn;
  }
  s.slip += s.yawRate * offset;
  // The last hair of a slide is no direction to look at.
  if (Math.abs(s.slip) < REST_MPS) s.slip = 0;
  if (locked && Math.abs(s.speed) < REST_MPS) s.speed = 0;
}
