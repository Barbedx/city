import { FRAME_GLSL } from '../../light/frame-block';

export const MIRROR_VERTEX = `#version 300 es
precision highp float;
${FRAME_GLSL}
uniform vec3 uAnchor;
uniform vec3 uAcross;
uniform vec3 uRise;
out vec2 vUV;
void main(){
  vUV=vec2((gl_VertexID & 1)==0?-1.0:1.0,gl_VertexID<2?-1.0:1.0);
  gl_Position=uViewProjection*vec4(uAnchor+vUV.x*uAcross+vUV.y*uRise,1.0);
}`;

export const MIRROR_FRAGMENT = `#version 300 es
precision highp float;
uniform mediump sampler2D uRear;
uniform vec4 uRect;
uniform vec3 uLens; // shape, ratio, interior
in vec2 vUV;
out vec4 colour;
void main(){
  vec2 rel=abs(vUV);
  float r=0.19;
  vec2 p=(rel-1.0)*vec2(max(uLens.y,1.0),max(1.0/uLens.y,1.0))+r;
  float edge=mix(length(rel)-1.0, length(max(p,0.0))+min(max(p.x,p.y),0.0)-r, uLens.x);
  if(edge>0.0)discard;
  // Convex wing glass shows a wider field at its thin outer edge.
  vec2 curve=vUV*(1.0-(1.0-uLens.z)*0.065*max(0.0,1.0-dot(vUV,vUV)));
  vec2 point=0.5+vec2(-0.5,0.5)*curve;
  vec3 reflected=texture(uRear,uRect.xy+point*uRect.zw).rgb;
  vec3 glass=reflected*vec3(0.88,0.934,0.96)+vec3(0.009,0.012,0.016);
  float bevel=smoothstep(-0.091,-0.035,edge);
  vec3 rim=mix(vec3(0.09,0.10,0.12),vec3(0.037),smoothstep(-0.04,0.0,edge));
  colour=vec4(mix(glass,rim,bevel),1.0);
}`;
