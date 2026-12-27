// Exercise the real pane projection and crossing times on WebGL. A flat
// test pane makes the expected displacement independent of a car mesh.
import { expect, test } from 'bun:test';
import { WINDSCREENS } from '../../src/render/cars/car-windscreens';
import { GLASS_GLSL } from '../../src/render/post/glass-rain';
import { DEPTH_GLSL } from '../../src/render/post/pass';
import { bladeLayout, BUS_BLADE, CAR_RAD_PER_S, SPINDLE_M } from '../../src/render/wiper-motion';
import { launchChrome } from '../../tools/shots';

const fragment = /* glsl */ `
precision highp float;
in vec2 vUV;
uniform sampler2D textureSampler;
uniform float dist;
uniform vec2 point;
out vec4 result;
${DEPTH_GLSL}
${GLASS_GLSL}
void main(){
  if(dist<0.0) result=vec4(lastWipe(point),0.0,0.0,1.0);
  else result=vec4(throughGlass(vec3(0.0),dist),1.0);
}`;

function crossingCases() {
  // The middle of each blade, halfway round the sweep. Sample 40 ms
  // after it passes the point in either direction.
  return [Math.PI / 2, (3 * Math.PI) / 2].flatMap(phase => {
    const cases = ['jetta', 'tavria', 'hero/cybertruck'].map(id => {
      const row = WINDSCREENS[id]!;
      const { left, reach, park, offset } = bladeLayout(row);
      const a = park + row[7]! / 2,
        r = 0.54 * reach;
      return {
        x: left + Math.cos(a) * r - Math.sin(a) * offset,
        y: SPINDLE_M + Math.sin(a) * r + Math.cos(a) * offset,
        left,
        reach,
        park,
        offset,
        sweep: row[7]!,
        time: phase / CAR_RAD_PER_S + 0.04,
        bus: 0,
      };
    });
    cases.push({
      x: BUS_BLADE.xM,
      y: BUS_BLADE.yM + BUS_BLADE.armM,
      left: 0,
      reach: 0,
      park: 0,
      offset: 0,
      sweep: 0,
      time: 1,
      bus: phase + (0.04 * 2 * Math.PI) / BUS_BLADE.cycleS,
    });
    return cases;
  });
}

test('rain follows the glass, vanishes behind nearer geometry and clears on both strokes', async () => {
  const browser = await launchChrome();
  try {
    const page = await browser.newPage();
    const stats = await page.evaluate(
      ({ fragment, cases }) => {
        const canvas = document.createElement('canvas');
        const size = 384;
        canvas.width = canvas.height = size;
        const gl = canvas.getContext('webgl2')!;
        const program = gl.createProgram()!;
        function add(type: number, code: string) {
          const shader = gl.createShader(type)!;
          gl.shaderSource(shader, '#version 300 es\n' + code);
          gl.compileShader(shader);
          if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
            throw Error(gl.getShaderInfoLog(shader)!);
          gl.attachShader(program, shader);
        }
        add(
          gl.VERTEX_SHADER,
          `out vec2 vUV;
        void main(){
          vUV=vec2(gl_VertexID==1?2.0:0.0,gl_VertexID==2?2.0:0.0);
          gl_Position=vec4(vUV*2.0-1.0,0.0,1.0);
        }`,
        );
        add(gl.FRAGMENT_SHADER, fragment);
        gl.linkProgram(program);
        if (!gl.getProgramParameter(program, gl.LINK_STATUS))
          throw Error(gl.getProgramInfoLog(program)!);
        gl.useProgram(program);
        const loc = (name: string) => gl.getUniformLocation(program, name);
        gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
        gl.texImage2D(
          gl.TEXTURE_2D,
          0,
          gl.RGBA,
          1,
          1,
          0,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          new Uint8Array([255, 255, 255, 255]),
        );
        gl.uniform4f(loc('zpLens'), 1, 1, -1, -0.2);
        gl.uniform4f(loc('glassSize'), 0.44, 0.7, 0, 0);
        gl.uniform4f(loc('glassEdges'), 0.44, 0.44, 0, 0.7);
        gl.uniform4f(loc('glassRain'), 27, 1, 0, 1.37);
        gl.disable(gl.DITHER);
        const draw = (x: number, dist: number) => {
          gl.uniform1f(loc('dist'), dist);
          gl.uniformMatrix4fv(loc('viewToGlass'), false, [
            1,
            0,
            0,
            0,
            0,
            1,
            0,
            0,
            0,
            0,
            -1,
            0,
            x,
            0.35,
            -0.5,
            1,
          ]);
          gl.drawArrays(gl.TRIANGLES, 0, 3);
          const px = new Uint8Array(size * size * 4);
          gl.readPixels(0, 0, size, size, gl.RGBA, gl.UNSIGNED_BYTE, px);
          return px.filter((_, i) => i % 4 === 0);
        };
        const front = draw(0, 5);
        const hidden = draw(0, 0.42);
        const glance = draw(0.125, 5);
        let rain = 0,
          mismatch = 0;
        const shift = size / 8;
        for (let i = 0; i < front.length; i++) {
          if (front[i]! > 20) rain++;
          if (i % size >= shift && Math.abs(front[i]! - glance[i - shift]!) > 2) mismatch++;
        }
        gl.viewport(0, 0, 1, 1);
        gl.uniform1f(loc('dist'), -1);
        const elapsed = cases.map(c => {
          gl.uniform4f(loc('glassSize'), 1, 1, c.park, c.offset);
          gl.uniform4f(loc('glassBlades'), c.left, c.reach, 0, 0);
          gl.uniform4f(loc('glassRain'), c.time, 1, c.bus, c.sweep);
          gl.uniform2f(loc('point'), c.x, c.y);
          gl.drawArrays(gl.TRIANGLES, 0, 3);
          const pixel = new Uint8Array(4);
          gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
          return pixel[0]! / 255;
        });
        return { rain, mismatch, hidden: hidden.some(v => v > 0), elapsed, error: gl.getError() };
      },
      { fragment, cases: crossingCases() },
    );
    expect(stats.error).toBe(0);
    expect(stats.rain).toBeGreaterThan(1000);
    expect(stats.rain).toBeLessThan(16000);
    expect(stats.hidden).toBeFalse();
    expect(stats.mismatch).toBeLessThan(10);
    for (const time of stats.elapsed) expect(time).toBeCloseTo(0.04, 2);
  } finally {
    await browser.close();
  }
});
