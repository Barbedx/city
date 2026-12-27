// Headlamps, rear lights, brake lights and turn signals share a reflector.
import { PART_CLASS } from '../../../traffic/car-parts';

export const CAR_LAMPS_GLSL = /* glsl */ `
    // A bowl of mirrors behind the lens, seen a little sideways as the eye moves.
    vec2 on = (vLocal.xy - vBoxMin.xy) / vec2(vBoxMin.w, vBoxMax.x);
    float most = max(albedo.r, 0.002);
    float orange = smoothstep(0.03, 0.1, albedo.g / most) * (1.0 - smoothstep(0.1, 0.35, albedo.b / most));
    float red = (1.0 - smoothstep(0.03, 0.1, albedo.g / most)) * step(0.02, albedo.r);
    float clear = clamp(1.0 - orange - red, 0.0, 1.0) * smoothstep(0.02, 0.15, albedo.g);
    vec2 slant = vWay.xy / max(abs(vWay.z), 0.3);
    vec2 inner = on - slant * vec2(0.28, 0.2);
    float ribs = 0.5 + 0.5 * sin(vLocal.x * 210.0);
    float cells = (0.5 + 0.5 * sin(vLocal.x * 260.0)) * (0.5 + 0.5 * sin(vLocal.y * 260.0));
    // Ribs and cells end before they get finer than the pixels.
    float fine = 1.0 - smoothstep(0.12, 0.35, fwidth(vLocal.x + vLocal.y) * 41.0);
    ribs = mix(0.5, ribs, fine);
    cells = mix(0.25, cells, fine);
    float bulb = exp(-dot(inner, inner) * 3.2);
    coat = 1.3;
    vec3 bowl = normalize(N - vec3(0.0, 0.7, 0.0) * inner.y - cross(N, vec3(0.0, 1.0, 0.0)) * inner.x * 0.8);
    if (part == ${PART_CLASS.frontLamp}) {
      vec3 mirrored = carMirror(reflect(-V, bowl), P, s, 0.25) * (0.45 + 0.35 * ribs);
      albedo *= mix(1.0, 0.18, clear);
      glow += mirrored * clear * 0.75;
      glow *= 1.0 - 0.5 * smoothstep(0.75, 1.35, max(abs(on.x), abs(on.y)));
      // Prismatic ridges scatter daylight even when the headlamps are off.
      glow += ambient * clear * (0.10 + 0.17 * ribs) * vec3(0.82,0.93,1.0);
      float lit = vLamps.x * max(night, 0.0);
      glow += vec3(1.0, 0.9, 0.72) * clear * lit * (0.6 + 9.0 * bulb) * (0.7 + 0.5 * ribs);
    } else {
      albedo *= 0.36 + 0.56 * cells;
      // The unlit red reflector still returns the daylight falling into its housing.
      glow += vec3(0.21, 0.002, 0.001) * red * (0.4 + cells) * bulb * ambient;
      float tail = vLamps.x * night;
      glow += vec3(1.0, 0.035, 0.015) * red * (0.35 + 1.5 * bulb) * (0.6 + 0.8 * cells)
        * max(tail * 0.8, vLamps.y * (2.2 + night));
    }
    float side = vLocal.x > 0.0 ? vLamps.w : vLamps.z;
    float corner = smoothstep(0.35, 0.7, abs(on.x));
    glow += vec3(1.0, 0.33, 0.015) * side * max(orange, corner * (1.0 - red * 0.6)) * (1.2 + 3.0 * bulb) * (0.7 + 0.6 * ribs);
`;
