import * as T from "three";

const tileMetres = 8;

function seededRandom(seed) {
  return () =>
    (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
}

export function createGrassTexture(groundSize, anisotropy) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  const size = canvas.width;
  const ctx = canvas.getContext("2d");
  const random = seededRandom(736);
  ctx.fillStyle = "#4c6235";
  ctx.fillRect(0, 0, size, size);

  // Paint soft patches across tile edges so the texture repeats seamlessly.
  for (let i = 0; i < 144; i++) {
    const x = random() * size;
    const y = random() * size;
    const radius = 14 + random() * 68;
    const tint = ["#263c2499", "#68793a99", "#82904f88", "#7e6f3d77"][i % 4];
    for (const dx of [-size, 0, size]) {
      for (const dy of [-size, 0, size]) {
        const px = x + dx;
        const py = y + dy;
        if (px + radius < 0 || py + radius < 0 || px - radius > size || py - radius > size) continue;
        const gradient = ctx.createRadialGradient(px, py, 0, px, py, radius);
        gradient.addColorStop(0, tint);
        gradient.addColorStop(1, tint.slice(0, 7) + "00");
        ctx.fillStyle = gradient;
        ctx.fillRect(px - radius, py - radius, 2 * radius, 2 * radius);
      }
    }
  }

  const speckles = ["#23381970", "#33502777", "#77934b88", "#9c9f6166", "#957e4c55"];
  for (let i = 0; i < 45000; i++) {
    const x = random() * size;
    const y = random() * size;
    const width = 0.55 + random() * 1.7;
    const length = 0.6 + random() * 2.5;
    ctx.fillStyle = speckles[i % speckles.length];
    ctx.fillRect(x, y, width, length);
    if (x + width > size) ctx.fillRect(x - size, y, width, length);
    if (y + length > size) ctx.fillRect(x, y - size, width, length);
    if (x + width > size && y + length > size) ctx.fillRect(x - size, y - size, width, length);
  }

  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.repeat.setScalar(groundSize / tileMetres);
  texture.anisotropy = anisotropy;
  return texture;
}

export function createGrassBlades(groundY) {
  const random = seededRandom(231);
  const positions = [];
  const colors = [];
  const base = new T.Color("#374725");
  const tips = ["#6e8b48", "#809847", "#4d7137", "#929652"].map(color => new T.Color(color));
  const tint = new T.Color();
  const radius = 13;

  for (let i = 0; i < 15000; i++) {
    const distance = radius * Math.sqrt(random());
    const fade = 1 - T.MathUtils.smoothstep(distance, 6, radius);
    if (random() > fade) continue;

    const angle = random() * Math.PI * 2;
    const x = Math.cos(angle) * distance;
    const z = Math.sin(angle) * distance;
    const patch = 0.85 + 0.15 * Math.sin(x * 1.7) * Math.cos(z * 2.3);
    const height = (0.025 + random() * 0.065) * patch * (0.55 + 0.45 * fade);
    const direction = random() * Math.PI * 2;
    tint.copy(tips[Math.floor(random() * tips.length)]).multiplyScalar(patch);

    for (let blade = 0; blade < 3; blade++) {
      const heading = direction + (blade * Math.PI * 2) / 3;
      const dx = Math.cos(heading);
      const dz = Math.sin(heading);
      const width = 0.005 + random() * 0.004;
      const lean = height * (0.25 + random() * 0.65);
      positions.push(
        x - dz * width, groundY, z + dx * width,
        x + dz * width, groundY, z - dx * width,
        x + dx * lean, groundY + height * (0.6 + random() * 0.4), z + dz * lean,
      );
      colors.push(base.r, base.g, base.b, base.r, base.g, base.b, tint.r, tint.g, tint.b);
    }
  }

  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();

  const mesh = new T.Mesh(
    geometry,
    new T.MeshStandardMaterial({
      vertexColors: true,
      side: T.DoubleSide,
      roughness: 1,
      envMapIntensity: 0.12,
    }),
  );
  mesh.receiveShadow = true;
  return mesh;
}
