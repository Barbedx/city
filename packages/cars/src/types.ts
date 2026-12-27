export type Propulsion = 'electric' | 'petrol' | 'diesel' | 'hybrid' | 'unknown';
export type DriveLayout = 'fwd' | 'rwd' | 'awd';
export type CarKind = 'sedan' | 'hatchback' | 'van';
export type CarRole = 'car' | 'bus' | 'hero' | 'police';

export interface Dimensions {
  length: number;
  width: number;
  height: number;
}

export interface Wheel {
  /** Absolute lateral offset; City mirrors it for the other side. All values are in metres. */
  x: number;
  z: number;
  radius: number;
  width: number;
}

export interface DrivingSpec {
  /** Kerb-to-kerb turning circle, wheelbase, and front track, in metres. */
  circle: number;
  wheelbase: number;
  track: number;
  /** Kerb mass in kg. */
  mass: number;
  /** Target speed in km/h and time from standstill in seconds. */
  sprint: readonly [number, number];
  /** Top speed in km/h. */
  top: number;
  /** Braking distance from 100 km/h on dry asphalt, in metres. */
  braking: number;
  /** Lateral grip in g. */
  grip: number;
  drive: DriveLayout;
}

export interface DriverDoor {
  cabin?: 'low' | 'high' | 'truck' | 'front' | 'wing';
  /** Hinge and closing edge along Z, or along −X for a front door, in metres. */
  hinge: number;
  end: number;
  /** Lower edge above the road, in metres. */
  sill: number;
  /** Windscreen post setback from belt to roof, in metres. */
  rake: number;
  /** Half-width at the handle, or nose depth for a front door, in metres. */
  side: number;
}

export interface CarEntry {
  id: string;
  name: string;
  kind: CarKind;
  role: CarRole;
  weight?: number;
  dimensionsM: Dimensions;
  asset: {
    file: string;
    bytes: number;
    sha256: string;
    /** All levels live in the same GLB, ordered from finest to coarsest. */
    lod: readonly { level: number; triangles: number }[];
    paintSrgb?: readonly [number, number, number];
    wheelsM?: { front: Wheel; rear: Wheel };
  };
  /** City source data can include gameplay estimates. */
  driving: DrivingSpec | null;
  propulsion: Propulsion;
  collider: {
    kind: 'box';
    source: 'manifest-bounds';
    /** Local centre in metres in the catalog coordinate frame. */
    centerM: readonly [number, number, number];
    /** Full box dimensions, in X/Y/Z order. */
    sizeM: readonly [number, number, number];
  };
  cabin: { driverDoor: DriverDoor } | null;
  provenance: { credits: string; propulsion?: string };
}

export interface CarCatalogV1 {
  version: 1;
  coordinateFrame: {
    unit: 'm';
    up: '+y';
    forward: '-z';
    origin: 'ground-center';
  };
  source: {
    manifestVersion: 1;
    manifest: 'models/manifest.json';
    credits: 'models/CARS-CREDITS.txt';
    manifestLicenseNotice: string;
    drivingSpecs: 'src/car-specs.ts';
    driverDoors: 'src/car-doors.ts';
  };
  cars: readonly CarEntry[];
}

/** Inputs supplied by the host adapter. A false City electric flag does not identify a powertrain. */
export interface CityCarSources {
  powertrains?: Readonly<Record<string, { kind: Exclude<Propulsion, 'unknown'>; source: string }>>;
  drivingSpecs: Readonly<Record<string, DrivingSpec & { electric?: boolean }>>;
  driverDoor: (id: string) => DriverDoor | null;
}
