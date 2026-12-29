// Wet windscreens in the existing colour/depth composite. All distances on
// the pane are in metres. No screen-space history to trail during a glance.
import { GLASS_TOP_M, VAN_SILL_M } from '../bus-windows';
import { BUS_BLADE, VAN_BLADE, CAR_PHASE_GLSL, CAR_RAD_PER_S, SPINDLE_M } from '../wiper-motion';

export const GLASS_UNIFORMS = [
  'viewToGlass',
  'glassRain',
  'glassSize',
  'glassEdges',
  'glassBlades',
  'glassCurve',
];

export const GLASS_GLSL = /* glsl */ `
uniform mat4 viewToGlass;
uniform vec4 glassRain; // clock, wetness (zero disables), seed or bus phase, signed sweep
uniform vec4 glassEdges; // half widths at sill and header, bottom, top
uniform vec4 glassSize; // half width, rise, parked angle, offset between blade and arm
uniform vec4 glassBlades; // two pairs of spindle X and reach
uniform vec4 glassCurve[6];
const float CYCLE = 6.283185307;
${CAR_PHASE_GLSL}

// Sample the same 4x6 crown as the rubber in the vertex shader.
float crown(vec2 p) {
  vec2 cell = clamp(vec2(abs(p.x),p.y)/glassSize.xy,0.0,1.0) * vec2(3.0,5.0);
  ivec2 at = min(ivec2(cell),ivec2(2,4));
  vec4 depths = mix(glassCurve[at.y],glassCurve[at.y+1],cell.y - float(at.y));
  return mix(depths[at.x],depths[at.x+1],cell.x - float(at.x));
}

// A blade visits each point twice in one cycle. Return phase elapsed since
// either crossing so rain falls on the newly cleared side of a moving blade.
float sinceWipe(float phase, float cosine) {
  float crossing = acos(clamp(cosine,-1.0,1.0));
  return min(mod(phase-crossing,CYCLE),mod(phase+crossing,CYCLE));
}

float carWipe(vec2 p, vec2 blade, float phase, float sweep) {
  vec2 v = p - vec2(blade.x,${SPINDLE_M});
  float r = length(v);
  if (r > blade.y+0.004 || r < max(0.08*blade.y,glassSize.w)) return 12.0;
  float offset = glassSize.w + ((r / blade.y - 0.08) / 0.92 - 0.5) * 0.018;
  float angle = atan(v.y,v.x) - asin(clamp(offset/r,0.0,1.0)) - glassSize.z;
  float f = angle/sweep;
  if (f<0.0 || f>1.0) return 12.0;
  return sinceWipe(phase, 1.0 - 2.0*f)/${CAR_RAD_PER_S};
}

float lastWipe(vec2 p) {
  if (glassRain.w == 0.0) {
    if (glassSize.y <= ${GLASS_TOP_M - VAN_SILL_M + 0.001}) {
      vec2 v = p - vec2(p.x<0.0 ? -${VAN_BLADE.spacingM} : 0.0,${VAN_BLADE.pivotM});
      float r = length(v);
      if (r < 0.158 || r > ${VAN_BLADE.reachM}) return 12.0;
      float f = (atan(v.y,v.x)-${VAN_BLADE.parkRad})/${VAN_BLADE.sweepRad};
      if(f<0.0 || f>1.0) return 12.0;
      return sinceWipe(glassRain.z,1.0-2.0*f) * (${BUS_BLADE.cycleS}/CYCLE);
    }
    // Coaches keep the blade upright. Both links move from the centre outward.
    float s = (abs(p.x)-${BUS_BLADE.xM}) / ${BUS_BLADE.armM};
    if (abs(s) >= 1.0) return 12.0;
    float a = asin(s);
    float y = p.y-${BUS_BLADE.yM}-${BUS_BLADE.armM}*sqrt(1.0-s*s);
    if (abs(a)>${BUS_BLADE.parkRad} || y<-${BUS_BLADE.lowerM} || y>${BUS_BLADE.upperM}) return 12.0;
    return sinceWipe(glassRain.z, -a/${BUS_BLADE.parkRad}) * (${BUS_BLADE.cycleS}/CYCLE);
  }
  float sweep = bladeSweep(glassRain.w,glassRain.y);
  if (abs(sweep)<0.001) return 12.0;
  float phase = bladePhase(glassRain.x,glassRain.z);
  float t = carWipe(p,glassBlades.xy,phase,sweep);
  if (glassBlades.w > 0.0) t = min(t,carWipe(p,glassBlades.zw,phase,sweep));
  return t;
}

vec3 beadRandom(vec2 index) {
  vec3 a = fract(index.xyx*vec3(0.1031,0.1030,0.0973));
  a += dot(a,a.yxz+33.33);
  return fract((a.xxy+a.yxx)*a.zyx);
}

// XY is the local normal, Z is time since landing, W is optical strength.
vec4 droplet(vec2 point, bool runner) {
  vec2 pitch = runner ? vec2(0.041,0.095) : vec2(0.014,0.015);
  vec2 cell = point/pitch;
  vec3 rnd = beadRandom(floor(cell)+vec2(87.0,runner ? 16.0 : 22.0));
  float period = (runner ? 1.3 : 0.56)*(1.0 + 1.2 * rnd.x);
  float generation = glassRain.x / period + rnd.y;
  float t = fract(generation);
  // Each new drop lands in a different spot. Thin out the very smallest
  // beads to avoid a lattice where the glass is almost edge-on.
  vec2 at = 0.19 + 0.62*fract(rnd.xy + vec2(0.618,0.472)*floor(generation));
  vec2 size = vec2(0.00073 + 0.00262 * rnd.z * rnd.z);
  if (runner) {
    at.y = 0.88 - t*t*0.78;
    at.x += (rnd.y-0.5)*0.09*t + 0.015*sin(20.0*t);
    size = vec2(0.0038,0.0052)*(0.67 + 0.58*rnd.z);
  }
  vec2 d = (fract(cell)-at)*pitch/size;
  float trail = 0.0;
  if (runner && d.y>0.0) {
    trail = (1.0 - smoothstep(0.0,0.48,abs(d.x))) * (1.0 - smoothstep(0.0,6.0,d.y));
    d.y *= 0.84;
  }
  float r2 = dot(d,d);
  if (r2 > 1.24 && trail <= 0.0) return vec4(0.0);
  float weight = (1.0-smoothstep(0.5,1.24,r2)) + 0.30*trail;
  weight *= smoothstep(0.0,0.19,rnd.z) * smoothstep(0.0,0.042,t)*(1.0-smoothstep(0.84,1.0,t));
  return vec4(d.x, min(d.y,0.96), t*period, weight);
}

vec3 throughGlass(vec3 color, float dist) {
  vec3 ray = mat3(viewToGlass)*zpViewPoint(vUV,1.0);
  vec3 eye = viewToGlass[3].xyz;
  if (ray.z<=0.01 || eye.z>=0.0) return color;
  vec2 p = eye.xy - ray.xy*(eye.z/ray.z);
  if (abs(p.x)>glassEdges.x+0.18 || p.y<glassEdges.z-0.18 || p.y>glassEdges.w+0.18) return color;
  float depth = (crown(p) - eye.z)/ray.z;
  p = eye.xy + ray.xy*depth;
  // Respect the dashboard, mirror, pillars and the blade itself.
  float width = mix(glassEdges.x,glassEdges.y,clamp(p.y/glassEdges.w,0.0,1.0));
  float inset = min(width-abs(p.x),min(p.y-glassEdges.z,glassEdges.w-p.y));
  // The outer ridge of a blade stands about 3 cm off the curved pane.
  if (inset<=0.0 || (dist-depth)*ray.z<0.034) return color;
  vec4 drop = droplet(p,false);
  vec4 large = droplet(p,true);
  if (large.w > drop.w) drop = large;
  if (drop.w <= 0.0 || drop.z>lastWipe(p)) return color;
  float strength = drop.w * smoothstep(0.0,0.045,inset) * glassRain.y;
  vec2 n = drop.xy;
  vec2 uv = vUV - n * vec2(0.032,0.066);
  vec3 refracted = textureLod(textureSampler,clamp(uv,0.0,1.0),0.0).rgb;
  float rim = clamp(dot(n,n),0.0,1.0);
  float highlight = max(0.0,1.0-2.9*length(n-vec2(-0.27,0.48)));
  vec3 lens = refracted * (0.92 - 0.31*rim - 0.21*n.y);
  lens += vec3(0.76,0.89,1.0)*(0.14*rim+0.66*highlight);
  return mix(color,lens,0.76*strength);
}
`;
