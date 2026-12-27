// Tyre and brake details in the unturned wheel's coordinates, in units of tyre radius.
import { PART_CLASS } from '../../../traffic/car-parts';

export const WHEEL_FINISH_GLSL = /* glsl */ `
  bool tyre = part == ${PART_CLASS.tyre};
  if (tyre) {
    albedo = min(albedo * 2.0, vec3(0.02));
    rough = 0.85;
  } else {
    f0 = albedo * 0.62;
    albedo *= 0.16;
    rough = part == ${PART_CLASS.rim} ? 0.42 : 0.34;
  }
#ifndef LEAN
  if (vPicture.z < 0.0 && range < 12.0) {
    float radius = length(vPicture.xy);
    float fine = 1.0 - smoothstep(0.01, 0.04, length(fwidth(vPicture.xy)));
    if (tyre && radius > 0.6) {
      float shoulder = smoothstep(0.91, 0.98, radius);
      float ribs = cos(atan(vPicture.y, vPicture.x) * 64.0 + abs(vLocal.x) * 100.0);
      float cuts = smoothstep(0.62, 0.97, ribs) * shoulder;
      float bead = smoothstep(0.66, 0.96, cos(radius * 150.0)) * (1.0 - shoulder);
      albedo *= 1.0 + fine * (0.32 * bead - 0.72 * cuts);
      rough -= fine * 0.16 * bead;
    } else if (part == ${PART_CLASS.disc}) {
      // The brake pad sweeps an annulus. Its centre sits in the shadow of the hub.
      float track = smoothstep(0.30, 0.32, radius) * (1.0 - smoothstep(0.52, 0.54, radius));
      float wear = 0.16 * cos(radius * 182.0) + 0.08 * cos(radius * 93.0);
      f0 *= mix(1.0, 0.34 + track * (1.15 + wear), fine);
      rough -= 0.09 * fine * track;
    }
  }
#endif
`;
