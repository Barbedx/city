// The figures of a car turned into what the dynamics step needs, worked out once per model. Pure.
import type { CarKind } from '../traffic/car-model';
import { CAR_SPECS, KIND_SPECS, type CarSpec, type DriveLayout } from './car-specs';

/** 'real': by the figures of each model; 'arcade': one forgiving car for all. */
export type PhysicsChoice = 'real' | 'arcade';

export interface RealCar {
  mass: number;
  /** Radius of the path of the car's middle at full lock, m. */
  radius: number;
  /** Sideways acceleration the tyres hold, m/s². */
  lateral: number;
  wheelbase: number;
  /** Effective power at the wheels, W, and speed above which power limits thrust. */
  watts: number;
  baseMps: number;
  /** Aerodynamic force per squared m/s, kg/m. */
  drag: number;
  /** Response to steering input, 1/s. */
  yawFollow: number;
  /** m/s */
  top: number;
  /** Most the driven wheels can put down on dry asphalt, m/s². */
  wheels: number;
  /** m/s² */
  brake: number;
  /** Share of the brake and of the grip left to this weight on slippery ground. */
  slick: number;
  /** Slowing with the pedals released, m/s². */
  coast: number;
  drive: DriveLayout;
}

const G = 9.81;
const ROLLING_MPS2 = 0.14;
// Approximate frontal area from track squared. Includes air density and drag coefficient.
const DRAG_KG_M3 = 0.13;
const REFERENCE_WHEELBASE_M = 2.6;
const REFERENCE_YAW_PER_S = 10;
const REFERENCE_MASS_KG = 1300;
const EV_BASE_MPS = 11;
const ENGINE_BASE_MPS = 13;

/** Wheel force is torque limited at launch, then power limited. Resistances act even at part throttle. */
export function driveAcceleration(
  car: RealCar,
  speed: number,
  pedal: number,
  grip: number,
): number {
  const thrust = (car.watts * pedal) / Math.max(car.baseMps, speed);
  const force = Math.min(thrust, car.wheels * grip * car.mass);
  return (force - car.drag * speed ** 2) / car.mass - ROLLING_MPS2;
}
const WHEELS_G: Record<DriveLayout, number> = { fwd: 0.55, rwd: 0.62, awd: 1.1 };
/** Engine braking and rolling; an electric car also recovers energy. */
const COAST_MPS2 = 0.5;
const REGEN_MPS2 = 1.3;
/** A heavier car is a little harder to stop and to hold on ice. */
const SLICK_EXPONENT = 0.15;

/** The rear axle turns round one centre with the outer front wheel on the turning circle. */
export function pathRadius({ circle, wheelbase, track }: CarSpec): number {
  const rear = Math.sqrt((circle / 2) ** 2 - wheelbase ** 2) - track / 2;
  return Math.hypot(rear, wheelbase / 2);
}

export function realFrom(spec: CarSpec): RealCar {
  const top = spec.top / 3.6;
  const hundred = 100 / 3.6;
  return {
    mass: spec.mass,
    radius: pathRadius(spec),
    lateral: spec.grip * G,
    wheelbase: spec.wheelbase,
    watts: spec.wheelKW * 1000,
    baseMps: spec.electric ? EV_BASE_MPS : ENGINE_BASE_MPS,
    drag: DRAG_KG_M3 * spec.track ** 2,
    // More yaw inertia delays turn-in, while the steady turning circle stays unchanged.
    yawFollow:
      REFERENCE_YAW_PER_S *
      (REFERENCE_WHEELBASE_M / spec.wheelbase) *
      Math.sqrt(REFERENCE_MASS_KG / spec.mass),
    top,
    wheels: WHEELS_G[spec.drive] * G * spec.grip,
    brake: hundred ** 2 / (2 * spec.braking),
    slick: Math.min(1.1, Math.max(0.8, (REFERENCE_MASS_KG / spec.mass) ** SLICK_EXPONENT)),
    coast: spec.electric ? REGEN_MPS2 : COAST_MPS2,
    drive: spec.drive,
  };
}

const table = <K extends string>(specs: Readonly<Record<K, CarSpec>>): Record<K, RealCar> =>
  Object.fromEntries(
    Object.entries<CarSpec>(specs).map(([id, spec]) => [id, realFrom(spec)]),
  ) as Record<K, RealCar>;

const MODELS: Readonly<Record<string, RealCar>> = table(CAR_SPECS);
const KINDS = table(KIND_SPECS);

/** The same object for the same car: it may be asked for every frame. */
export const realCarOf = (model: string | undefined, kind: CarKind): RealCar =>
  (model ? MODELS[model.replace(/^hero\//, '')] : undefined) ?? KINDS[kind];
