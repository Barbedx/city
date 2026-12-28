// Local coordinates are measured on the suspended vehicle. Mirror lenses are
// independent of the paint UVs and move with the same frame as the driver's eye.
import { centreMirror } from './cabin-mirror';
import { BUS_PANES, busGlass } from '../bus-mirrors';
import { routeBusKind, SHAPES } from '../../bus/seats';

export interface Mirror {
  x: number;
  y: number;
  z: number;
  halfWidth: number;
  halfHeight: number;
  /** Depth change across the plane per metre. */
  rake: number;
  slope: number;
  /** 0 for an oval, through to 1 for a rounded rectangle. */
  square: number;
  /** Optical axis, radians towards the passenger and down towards the road. */
  yaw: number;
  down: number;
  horizontal: number;
  /** Interior mirror, or the driver's (-1) and passenger's (1) sides. */
  side: number;
  /** Area of the shared picture in pixels. */
  left: number;
  bottom: number;
  width: number;
  height: number;
}

// x, y, z, half-width, half-height in millimetres. The last three
// parameters are horizontal and vertical rake and the shape of the rim.
type Wing = readonly [number, number, number, number, number, number, number, number];
const modern = (x: number, y: number, z: number): Wing => [x, y, z, 66, 45, 0.259, 0, 0];
const classic = (x: number, y: number, z: number): Wing => [x, y, z, 82, 47, 0, 0, 0.65];
// prettier-ignore
const WINGS:Readonly<Record<string,Wing>>={
 jetta:modern(935,1065,-729),
 inster:modern(855,1100,-770),
 enyaq:modern(985,1150,-732),
 jimny:modern(805,1210,-398),
 smart:modern(875,1040,-385),
 'octavia-combi':modern(955,1020,-631),
 'passat-b3':modern(905,1000,-695),
 cabriolet:modern(925,1040,-718),
 'police-corolla':modern(935,1000,-547),
 'police-duster':modern(945,1140,-467),
 vaz2101:classic(839,848,-833),
 samara:classic(791,823,-679),
 tavria:classic(926,818,-693),
 vaz2104:[875,1116,-784,66,36,.28,.014,.77],
 vaz2107:[813,1023,-736,54,48,.166,0,.7],
 octavia:[864,978,-645,57,46,.593,.04,.57],
 microlino:[720,990,-662,65,66,0,0,0],
 nexia:[912,945,-555,75,47,.308,-.103,.28],
 bogdan:[1284,1799,-3347,83,121,0,0,.7],
 gazelle:[825,1332,-1363,39,88,0,0,.81],
 'hero/cybertruck':[1125,1172,-961,81,42,0,0,.89],
 'hero/sedan':[897,974,-541,83,38,0,0,.69],
};

export function fittedMirrors(model: string): Mirror[] {
  const result: Mirror[] = [];
  const kind = routeBusKind(model);
  const centre = centreMirror(model);
  if (centre) result.push(centre);
  for (const side of [-1, 1]) {
    const left = side === -1 ? 0 : 144;
    if (kind) {
      result.push({
        ...busGlass(SHAPES[kind], side, BUS_PANES[0]),
        halfWidth: 0.089,
        halfHeight: 0.163,
        rake: 0,
        square: 0.89,
        side,
        yaw: side * 0.166,
        down: 0.299,
        horizontal: 0.484,
        left,
        bottom: 0,
        width: 100,
        height: 180,
      });
      result.push({
        ...busGlass(SHAPES[kind], side, BUS_PANES[1]),
        halfWidth: 0.09,
        halfHeight: 0.05,
        rake: 0,
        square: 0.87,
        side,
        yaw: side * 0.47,
        down: 0.704,
        horizontal: 1.168,
        left,
        bottom: 180,
        width: 108,
        height: 60,
      });
    } else {
      const wing: Wing | undefined =
        model === 'gazelle' && side < 0 ? [810, 1329, -1339, 52, 89, 0, 0, 0.8] : WINGS[model];
      if (!wing) continue;
      const [x, y, z, w, h, rake, slope, square] = wing;
      const split = model === 'gazelle';
      const van = split || model === 'bogdan';
      result.push({
        x: (side * x) / 1000,
        y: y / 1000,
        z: z / 1000,
        halfWidth: w / 1000,
        halfHeight: h / 1000,
        rake: rake * side,
        slope,
        square,
        side,
        yaw: side * (van ? 0.179 : 0.222),
        down: van ? 0.228 : 0.087,
        horizontal: van ? 0.52 : 0.727,
        left,
        bottom: 88,
        width: van ? 88 : 144,
        height: split ? 104 : van ? 152 : 96,
      });
      if (split) {
        const upper = result[result.length - 1]!;
        result.push({
          ...upper,
          x: side < 0 ? -0.775 : upper.x,
          y: 1.168,
          halfWidth: side < 0 ? 0.043 : upper.halfWidth,
          halfHeight: 0.03,
          yaw: side * 0.49,
          down: 0.616,
          horizontal: 1.182,
          bottom: 192,
          height: 48,
        });
      }
    }
  }
  return result;
}
