// Weather sticks to the vehicle, including on pitched roads. The glass, number
// plates and lamps stay clear of settled snow. No additional textures or passes.
import { PART_CLASS } from '../../../traffic/car-parts';

export const CAR_WEATHER_GLSL = /* glsl */ `
  float wet = uHalo.w;
  float winter = uSeason.x;
  vec3 grit = mix(vec3(0.20,0.165,0.12),vec3(0.35,0.35,0.34),winter);
  float dusty = (0.06 + 0.36 * fract(seed * 0.618)) * (1.0 - 0.72 * wet + 0.47 * winter);
  if (vPlace.w < ${PART_CLASS.tyre - 0.5} || part == ${PART_CLASS.gloss}) {
    // Dirt travels up from the sills. Do not resolve individual splashes on distant cars.
    float splash = 0.5;
#ifndef LEAN
    if (vLocal.y < 0.71 && range < 22.0) {
      vec3 p = vLocal.xyz;
      splash = noise(p.zy * vec2(3.0,6.0) + p.xx * 4.0 + seed) * 0.6
             + noise(p.xy * vec2(23.0,19.0) - p.zz * 11.0) * 0.4;
      splash = mix(splash,0.5,smoothstep(14.0,22.0,range));
    }
#endif
    float dirt = (1.0 - smoothstep(0.08, 0.55, vLocal.y + (splash - 0.5) * 0.32)) * (0.35 + 0.5 * splash);
    float dust = dusty * (dirt + 0.04 * max(N.y, 0.0));
    albedo = mix(albedo, grit, dust);
    f0 = mix(f0, vec3(0.03), dust);
    coat *= 1.0 - 0.9 * dust;
    glow *= 1.0 - 0.6 * dust;
  } else if (wheel) {
    bool rubber = part == ${PART_CLASS.tyre};
    albedo = mix(albedo, grit, dusty * (rubber ? 0.038 : 0.06));
    if (rubber) {
      albedo *= 1.0 - 0.44 * wet;
      rough -= 0.27 * wet;
    } else f0 *= 1.0 - dusty * 0.4;
  }
  if (winter > 0.0 && painted && N.y > 0.38 && vLocal.y > 0.55) {
    // Cars with a driver have a brushed roof and a warm bonnet. A parked
    // vehicle holds a thicker layer across the bonnet and luggage lid.
    float roof = smoothstep(vBoxMax.y - 0.18,vBoxMax.y,vLocal.y);
    float rim = smoothstep(0.16,0.5,abs(vLocal.x));
    float hold = mix(0.79, 0.08 + 0.12 * rim + roof * (0.28 + 0.15*rim), vLocal.w);
    float flake = 0.5;
#ifndef LEAN
    if (range < 24.0) {
      vec2 uv = vLocal.xz + vec2(mod(seed,64.0),0.0);
      flake = mix(noise(uv*vec2(4.0,2.4)),noise(uv*vec2(67.0,39.0)),0.38);
      flake = mix(flake,0.5,smoothstep(12.0,24.0,range));
    }
#endif
    float bias = (flake-0.5)*(0.85+0.26*roof);
    float lying = smoothstep(0.38,0.89,N.y) * smoothstep(0.28,0.56,hold+bias);
    albedo = mix(albedo,vec3(0.73,0.79,0.85)*(0.88+0.22*flake),lying);
    f0 = mix(f0,vec3(0.023),lying);
    coat *= 1.0-lying;
    rough = mix(rough,0.89,lying);
  }
  if (wet > 0.0 && (painted || pane)) {
    rough *= 1.0 - 0.38 * wet;
    coat += wet * 0.27;
#ifndef LEAN
    if (range < 8.0) {
      // A bead refracts a small part of the street reflection. Filter it
      // out when its diameter would fall below a pixel.
      vec2 uv = (vLocal.xz + vLocal.y * vec2(-0.74,0.95)) * 36.0;
      float detail = 1.0 - smoothstep(0.07,0.37,length(fwidth(uv)));
      vec2 cell = floor(uv);
      vec2 centre = vec2(hash21(cell),hash21(cell+8.1));
      vec2 at = fract(uv) - 0.22 - 0.56 * centre;
      float r2 = dot(at,at);
      float bead = (1.0-smoothstep(0.002,0.016+0.034*centre.x,r2))*wet*detail;
      N = normalize(N + vec3(at.x,at.y,-at.x) * (1.4*bead));
      glow += ambient * (0.22 * bead * smoothstep(0.0,0.11,at.y));
    }
#endif
  }
`;
