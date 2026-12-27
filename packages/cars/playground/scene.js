import * as T from "three";
import { createGrassBlades, createGrassTexture } from "./grass.js";

// One 4 m tile. Reuse the canvas and texture across surface changes.
function drawTile(canvas, kind) {
  let seed = 42;
  const rand = () =>
    (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  const ctx = canvas.getContext("2d");
  const size = canvas.width;
  const colors = {
    asphalt: "#505359",
    pavers: "#484443",
    dirt: "#a27951",
    snow: "#e3ebf4",
  };
  ctx.fillStyle = colors[kind];
  ctx.fillRect(0, 0, size, size);
  if (kind === "pavers") {
    for (let y = 0; y < size; y += 32)
      for (let x = -(y % 64); x < size; x += 64) {
        const tone = 112 + rand() * 40;
        ctx.fillStyle = `rgb(${tone + 8},${tone},${tone - 6})`;
        ctx.beginPath();
        ctx.roundRect(x + 1, y + 1, 62, 30, 3);
        ctx.fill();
        ctx.fillStyle = "#ffffff35";
        ctx.fillRect(x + 4, y + 2, 56, 1);
      }
  }
  if (kind === "dirt") {
    for (let i = 0; i < 32000; i++) {
      ctx.fillStyle = rand() < 0.5 ? "#22200665" : "#f2df8466";
      ctx.fillRect(
        rand() * size,
        rand() * size,
        1 + rand() * 2,
        rand() * 3,
      );
    }
  }
  if (kind === "dirt" || kind === "snow") {
    ctx.fillStyle = "#41352b24";
    for (const x of [130, 330]) ctx.fillRect(x, 0, 52, size);
  }
  const pixels = ctx.getImageData(0, 0, size, size);
  for (let i = 0; i < pixels.data.length; i += 4) {
    const delta = (rand() + rand() - 1) * (kind === "asphalt" ? 68 : 34);
    for (let j = 0; j < 3; j++) pixels.data[i + j] += delta;
  }
  ctx.putImageData(pixels, 0, 0);
  if (kind === "asphalt") {
    ctx.fillStyle = "#edece18a";
    ctx.fillRect(0, 0, 11, size);
  }
}

const times = {
  dawn: {
    sky: 0xffceab,
    sun: 0xffc594,
    direction: [5, 2, -4],
    power: 1.65,
    fill: 0xaabaee,
    ambient: 0.74,
    env: 0.67,
  },
  day: {
    sky: 0xc3d7e6,
    sun: 0xfff9ed,
    direction: [-3, 6, -4],
    power: 2,
    fill: 0xe5f1ff,
    ambient: 1,
    env: 1,
  },
  dusk: {
    sky: 0xc97c68,
    sun: 0xff8c42,
    direction: [-5, 1.8, 4],
    power: 2.45,
    fill: 0xb3a5df,
    ambient: 0.58,
    env: 0.48,
  },
  night: {
    sky: 0x101931,
    sun: 0x90baff,
    direction: [3, 4, 2],
    power: 1.1,
    fill: 0x7799dd,
    ambient: 0.36,
    env: 0.21,
  },
};

export function createSceneControls(scene, renderer, invalidate) {
  const tile = document.createElement("canvas");
  tile.width = tile.height = 512;
  const texture = new T.CanvasTexture(tile);
  texture.colorSpace = T.SRGBColorSpace;
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.repeat.set(60, 60);
  texture.offset.set(0.5, 0);
  const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  texture.anisotropy = anisotropy;
  const groundSize = 240;
  const ground = new T.Mesh(
    new T.PlaneGeometry(groundSize, groundSize),
    new T.MeshStandardMaterial({
      map: texture,
      roughness: 1,
      envMapIntensity: 0.12,
    }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.012;
  ground.receiveShadow = true;
  const sun = new T.DirectionalLight();
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.normalBias = 0.016;
  sun.shadow.bias = -0.0003;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  const fill = new T.HemisphereLight(0xffffff, 0x8b8293);
  scene.add(ground, sun, fill);
  const lamps = [-1, 1].map(() => {
    const light = new T.SpotLight(0xffedcf, 0, 14, 0.56, 0.72);
    scene.add(light, light.target);
    return light;
  });
  const surface = document.getElementById("surface");
  let grassTexture;
  let grassBlades;
  surface.onchange = () => {
    const grass = surface.value === "grass";
    if (grass) {
      grassTexture ??= createGrassTexture(groundSize, anisotropy);
      if (!grassBlades) {
        grassBlades = createGrassBlades(ground.position.y);
        scene.add(grassBlades);
      }
    } else {
      drawTile(tile, surface.value);
      texture.needsUpdate = true;
    }
    ground.material.map = grass ? grassTexture : texture;
    if (grassBlades) grassBlades.visible = grass;
    invalidate();
  };
  surface.onchange();
  const buttons = document.querySelectorAll("#time button");
  const glow = { value: 0 };
  function applyTime(key) {
    const t = times[key];
    for (const b of buttons) b.setAttribute("aria-pressed", b.value === key);
    scene.background ??= new T.Color();
    scene.background.setHex(t.sky);
    scene.fog = new T.FogExp2(t.sky, scene.fog?.density ?? 0.026);
    scene.environmentIntensity = t.env;
    sun.color.setHex(t.sun);
    sun.position
      .set(...t.direction)
      .normalize()
      .multiplyScalar(22);
    sun.intensity = t.power;
    fill.color.setHex(t.fill);
    fill.intensity = t.ambient;
    glow.value = key === "night" ? 1 : key === "dusk" ? 0.4 : 0;
    for (const lamp of lamps) lamp.intensity = glow.value * 54;
    invalidate();
  }
  for (const b of buttons) b.onclick = () => applyTime(b.value);
  applyTime("day");
  return {
    glow,
    fit({ width, height, length }) {
      const span = Math.max(length, height * 3.5, 5);
      Object.assign(sun.shadow.camera, {
        left: -span,
        right: span,
        bottom: -span,
        top: span,
      });
      sun.shadow.camera.updateProjectionMatrix();
      lamps.forEach((lamp, i) => {
        const x = (i === 0 ? -1 : 1) * width * 0.33;
        lamp.position.set(x, Math.min(0.94, height * 0.4), -length / 2);
        lamp.target.position.set(x * 1.5, 0, -length / 2 - 2.3);
      });
    },
  };
}
