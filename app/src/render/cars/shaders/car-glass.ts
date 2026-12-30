// The windows of a car. A model without an inside gets one here: the ray goes into a box with
// seats, a dashboard, a steering wheel and whoever drives, and out through another window. Needs
// car-mirror.ts before it.

import { EYE_RANGE_M } from '../car-format';

export const CAR_GLASS_GLSL = `
const float NOTHING = 1e3;
/** Way along the ray to a box, or NOTHING. */
float boxWay(vec3 p, vec3 inverse, vec3 middle, vec3 size) {
  vec3 t = (middle - p) * inverse;
  vec3 k = abs(inverse) * size;
  vec3 from = t - k, to = t + k;
  float a = max(from.x, max(from.y, from.z));
  return a < min(to.x, min(to.y, to.z)) && a > 0.0 ? a : NOTHING;
}
/** Way along the ray to an egg, or NOTHING. */
float eggWay(vec3 p, vec3 d, vec3 middle, vec3 size) {
  vec3 o = (p - middle) / size, r = d / size;
  float a = dot(r, r), b = dot(o, r), c = dot(o, o) - 1.0;
  float h = b * b - a * c;
  return h > 0.0 && b < 0.0 ? (-b - sqrt(h)) / a : NOTHING;
}
/**
 * The inside of a car from point p along d (length 1), both in car axes. \`box\`: MODEL_TEXEL.cabinMin. \`light\`: daylight in the
 * cabin, \`through\`: what shows behind the car.
 */
vec3 carInside(vec3 p, vec3 d, vec4 box, vec3 high, float driver, float seed, vec3 light, vec3 through) {
  vec3 low = vec3(-high.x, box.yz);
  float rows = floor(box.w);
  float eye = fract(box.w) * ${EYE_RANGE_M}.0;
  float belt = low.y;
  float bottom = belt - 0.5;
  vec3 inverse = 1.0 / mix(d, vec3(1e-4), vec3(lessThan(abs(d), vec3(1e-4))));
  vec3 far = max((vec3(low.x, bottom, low.z) - p) * inverse, (high - p) * inverse);
  float end = min(far.x, min(far.y, far.z));
  vec3 q = p + d * end;
  vec3 cloth = mix(vec3(0.05, 0.05, 0.055), vec3(0.13, 0.1, 0.075), step(0.6, fract(seed * 0.37)));
  vec3 seen = cloth * 0.7 * light * clamp((q.y - bottom) / (high.y - bottom), 0.15, 1.0);
  if (end == far.y) {
    seen = d.y > 0.0 ? through : cloth * 0.12 * light;
  } else {
    // Out through the other windows. The real cabin has no posts either: its shell shows no backs.
    float open = smoothstep(belt + 0.01, belt + 0.03, q.y);
    seen = mix(seen, through, open);
  }
  float way = end;
  float middle = high.x * 0.5;
  float t = boxWay(p, inverse, vec3(0.0, belt - 0.27, low.z + 0.3), vec3(high.x, 0.25, 0.16));
  if (t < way) { way = t; seen = vec3(0.03) * light; }
  // Seats and people where the real cabin has them (cabin-shell.ts, driver-pose.ts).
  float pitch = rows > 2.5 ? (high.z - box.x - 0.15) / rows : 0.87;
  int count = int(min(rows, 5.0));
  for (int i = 0; i < count; i++) {
    float z = box.x + 0.17 + float(i) * pitch;
    float s = p.x + d.x * clamp((z - p.z) * inverse.z, 0.0, end) < 0.0 ? -1.0 : 1.0;
    vec3 size = i == 0 || rows > 2.5 ? vec3(middle * 0.72, 0.3, 0.06) : vec3(high.x * 0.9, 0.3, 0.06);
    vec3 at = vec3(size.x > middle ? 0.0 : middle * s, eye - 0.42, z);
    t = min(boxWay(p, inverse, at, size), boxWay(p, inverse, vec3(middle * s, eye, z + 0.02), vec3(0.11, 0.08, 0.05)));
    if (size.x < middle) t = min(t, boxWay(p, inverse, vec3(-at.x, at.yz), size));
    if (t < way) {
      way = t;
      vec3 on = p + d * t;
      // Lighter where the sky reaches: the tops, and the face turned to the windscreen.
      float top = smoothstep(-0.45, 0.25, on.y - belt) * (on.z < z - (size.z - 0.015) ? 1.0 : 0.65);
      seen = cloth * light * (0.35 + 1.1 * top);
    }
  }
  if (driver > 0.5) {
    // On the left, a little before the backrest.
    vec3 seat = vec3(-middle, eye - 0.235, box.x);
    vec3 shirt = 0.1 + 0.2 * vec3(fract(seed * 0.71), fract(seed * 0.43), fract(seed * 0.89));
    t = eggWay(p, d, seat + vec3(0.0, -0.12, 0.0), vec3(0.23, 0.29, 0.13));
    if (t < way) {
      way = t;
      vec3 shoulder = (p + d * t - seat) / vec3(0.23,0.29,0.13);
      float beltLine = abs(shoulder.x + 0.75 * shoulder.y + 0.13);
      float strap = 1.0 - smoothstep(0.07,0.13,beltLine);
      seen = mix(shirt,vec3(0.025),strap) * light * (0.59 + 0.34 * shoulder.y);
    }
    vec3 head = seat + vec3(0.0, 0.235, -0.03);
    t = eggWay(p, d, head, vec3(0.085, 0.12, 0.1));
    if (t < way) {
      way = t;
      vec3 on = p + d * t - head;
      float contour = clamp(0.62 + 2.4 * on.y - 2.0 * on.z, 0.28, 1.0);
      seen = mix(vec3(0.55, 0.34, 0.23) * contour, vec3(0.05, 0.035, 0.025), smoothstep(-0.01, 0.01, on.z + on.y * 0.9 - 0.035)) * light;
    }
  }
  // The rim of the steering wheel.
  t = (low.z + 0.6 - p.z) * inverse.z;
  vec3 hand = p + d * t;
  if (t > 0.0 && t < way && abs(length(vec2(hand.x + middle, (hand.y - belt + 0.1) * 1.1)) - 0.18) < 0.013)
    seen = vec3(0.02) * light;
  return seen;
}
`;
