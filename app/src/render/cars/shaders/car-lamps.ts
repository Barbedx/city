import { LENS_UV_RADIUS } from '../car-format';
// Headlamps, rear lights, brake lights and turn signals share a reflector.
import { PART_CLASS } from '../../../traffic/car-parts';
import { OVERCAST_BEAM } from '../../light/hour-look';

// Emissive lens and halo turn on together at dusk and in rain or fog.
export const RUNNING_LIGHT = `max(smoothstep(0.05, 0.28, uSun.w), ${OVERCAST_BEAM} * uBounce.w)`;

export const CAR_LAMPS_GLSL = /* glsl */ `
    // A bowl of mirrors behind the lens, seen a little sideways as the eye moves.
    vec2 on = (vLocal.xy - vBoxMin.xy) / vec2(vBoxMin.w, vBoxMax.x);
    bool lens = vPicture.z < -1.5;
    vec2 aperture = lens ? (vPicture.xy - 0.5) / ${LENS_UV_RADIUS} : on;
    float most = max(albedo.r, 0.002);
    float orange = smoothstep(0.03, 0.1, albedo.g / most) * (1.0 - smoothstep(0.1, 0.35, albedo.b / most));
    float red = (1.0 - smoothstep(0.03, 0.1, albedo.g / most)) * step(0.02, albedo.r);
    float clear = clamp(1.0 - orange - red, 0.0, 1.0) * smoothstep(0.02, 0.15, albedo.g);
    vec2 slant = vWay.xy / max(abs(vWay.z), 0.3);
    vec2 inner = aperture - slant * vec2(0.28, 0.2);
    float edge = smoothstep(0.48,1.08,dot(aperture,aperture));
    float ribs = 0.5 + 0.5 * sin(vLocal.x * 210.0);
    vec2 prism = vLocal.xy * vec2(307.0,352.0) - slant * 1.7;
    float cells = (0.5 + 0.5 * sin(prism.x)) * (0.5 + 0.5 * sin(prism.y));
    // Ribs and cells end before they get finer than the pixels.
    float fine = 1.0 - smoothstep(0.9, 3.1, max(fwidth(prism.x), fwidth(prism.y)));
    ribs = mix(0.5, ribs, fine);
    cells = mix(0.25, cells, fine);
    float bulb = exp(-dot(inner, inner) * 3.2);
    coat = 1.3;
    // A convex cover over the concave reflector. Its glint tracks the camera across the lens.
    if (lens) {
      vec3 across = cross(vec3(0.0,1.0,0.0), N) * sign(N.z);
      N = normalize(N + (across * aperture.x + vec3(0.0,aperture.y,0.0))*0.19);
      albedo *= 1.0 - 0.38 * edge;
    }
    vec3 bowl = normalize(N - vec3(0.0, 0.7, 0.0) * inner.y - cross(N, vec3(0.0, 1.0, 0.0)) * inner.x * 0.8);
    if (part == ${PART_CLASS.frontLamp}) {
      vec3 mirrored = carMirror(reflect(-V, bowl), P, s, 0.25) * (0.45 + 0.35 * ribs);
      albedo *= mix(1.0, 0.18, clear);
      float iris = smoothstep(0.025,0.26,dot(inner,inner));
      glow += mirrored * clear * mix(0.44,0.95,iris);
      if (lens) {
        float focus = exp(-24.0*dot(inner,inner));
        glow += (focus*vec3(0.68,0.85,1.0) + vec3(0.52,0.66,0.79)*iris*(1.0-edge))*ambient*0.55;
      }
      glow *= 1.0 - 0.5 * smoothstep(0.75, 1.35, max(abs(on.x), abs(on.y)));
      // Prismatic ridges scatter daylight even when the headlamps are off.
      glow += ambient * clear * (0.10 + 0.17 * ribs) * vec3(0.82,0.93,1.0);
      float lit = vLamps.x * max(night, 0.0);
      glow += vec3(1.0, 0.9, 0.72) * clear * lit * (0.6 + 9.0 * bulb) * (0.7 + 0.5 * ribs);
    } else {
      float guide = 1.0 - smoothstep(0.12,0.50,abs(inner.y));
      albedo *= 0.37 + 0.33 * cells + 0.16 * guide;
      glow += red * vec3(0.14,0.003,0.002) * guide * (0.7+0.6*cells) * ambient;
      // The unlit red reflector still returns the daylight falling into its housing.
      glow += vec3(0.18, 0.002, 0.001) * red * (0.39 + 0.77*cells) * bulb * ambient;
      float tail = vLamps.x * night;
      glow += vec3(1.0, 0.035, 0.015) * red * (0.35 + 1.5 * bulb) * (0.6 + 0.8 * cells)
        * max(tail * 0.8, vLamps.y * (2.2 + night));
    }
    float side = vLocal.x > 0.0 ? vLamps.w : vLamps.z;
    float corner = smoothstep(0.35, 0.7, abs(on.x));
    glow += vec3(1.0, 0.33, 0.015) * side * max(orange, corner * (1.0 - red * 0.6)) * (1.2 + 3.0 * bulb) * (0.7 + 0.6 * ribs);
`;
