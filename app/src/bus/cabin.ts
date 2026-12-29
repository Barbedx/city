// All walking is relative to the floor. A moving bus cannot drag the rider down
// the aisle. The place ID remains the nearest standing slot for network peers.
import { placesOf, SHAPES, type Place } from './seats';
import { otherPlace, turnPlace } from './ride';
import type { BusKind } from './types';

const FRONT = -3.55,
  BACK = 4.1,
  WALK_MPS = 1.45;
export class Cabin {
  private readonly places: readonly Place[];
  private aisleZ = 0;
  private side = -1;
  private lastSide = 0;
  speed = 0;
  constructor(
    readonly kind: BusKind,
    public place: number,
  ) {
    this.places = placesOf(kind);
    this.aisleZ = this.here.z;
  }
  get here() {
    return this.places[this.place]!;
  }
  get position(): Place {
    if (this.kind !== 'city' || this.here.seated) return this.here;
    return { x: 0, z: this.aisleZ, floor: SHAPES.city.floor, seated: false };
  }
  private nearest(seated: boolean) {
    let best = this.place,
      gap = Infinity;
    for (let i = 0; i < this.places.length; i++) {
      const p = this.places[i]!;
      if (p.seated !== seated) continue;
      // At the doors use the opposite side rather than jumping to a distant row.
      const d = Math.abs(this.aisleZ - p.z) + (seated && Math.sign(p.x) !== this.side ? 0.6 : 0);
      if (d < gap) {
        gap = d;
        best = i;
      }
    }
    return best;
  }
  step(dt: number, forward: number, strafe: number, toggle: boolean) {
    this.speed = 0;
    const side = Math.sign(strafe);
    if (toggle) {
      if (this.kind !== 'city') this.place = turnPlace(this.kind, this.place);
      else if (this.here.seated) {
        this.aisleZ = Math.min(BACK, this.here.z);
        this.side = Math.sign(this.here.x);
        this.place = this.nearest(false);
      } else this.place = this.nearest(true);
    } else if (this.kind === 'city' && !this.here.seated) {
      const start = this.aisleZ;
      this.aisleZ = Math.max(FRONT, Math.min(BACK, start - forward * WALK_MPS * dt));
      this.speed = dt > 0 ? (start - this.aisleZ) / dt : 0;
      if (side) this.side = side;
      this.place = this.nearest(false);
    } else if (side && side !== this.lastSide) {
      this.place = otherPlace(this.kind, this.place, side as 1 | -1, this.here.seated);
    }
    this.lastSide = side;
  }
}
