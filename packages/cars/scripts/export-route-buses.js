// bun scripts/export-route-buses.js ../bell/city
// Uses the City checkout's installed Babylon.js, Playwright and route sources.
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createHash } from 'node:crypto';

const city = resolve(process.argv[2] ?? '../bell/city');
const app = join(city, 'app');
const assets = new URL('../models/', import.meta.url);
const { chromium } = await import(join(app, 'node_modules/playwright-core/index.mjs'));
const temp = await mkdtemp(join(tmpdir(), 'cars-route-buses-'));
const entry = join(temp, 'export.js');
const source = file => JSON.stringify(join(app, file));

try {
  await writeFile(entry, `
    import { Engine } from ${source('node_modules/@babylonjs/core/Engines/engine.js')};
    import { Scene } from ${source('node_modules/@babylonjs/core/scene.js')};
    import * as T from ${JSON.stringify(resolve(import.meta.dirname, '../node_modules/three/build/three.module.js'))};
    import { GLTFExporter } from ${JSON.stringify(resolve(import.meta.dirname, '../node_modules/three/examples/jsm/exporters/GLTFExporter.js'))};
    import { createBusModel } from ${source('src/render/bus-mesh.ts')};
    import { SHAPES, routeBusModel } from ${source('src/bus/seats.ts')};
    import network from ${source('src/bus/routes.json')};

    const engine = new Engine(document.createElement('canvas'));
    const times = [0, 0.2, 0.6];
    const vector = ({ x, y, z }) => [x, y, z];

    function geometry(source) {
      const mesh = new T.BufferGeometry();
      for (const [babylon, three, size] of [
        ['position', 'position', 3], ['normal', 'normal', 3], ['color', 'color', 4], ['uv', 'uv', 2],
      ]) {
        const values = source.getVerticesData(babylon);
        if (values) mesh.setAttribute(three, new T.Float32BufferAttribute(values, size));
      }
      const indices = Array.from(source.getIndices());
      const point = i => new T.Vector3().fromBufferAttribute(mesh.attributes.position, i);
      const normal = new T.Vector3().fromBufferAttribute(mesh.attributes.normal, indices[0]);
      const [a, b, c] = indices.slice(0, 3).map(point);
      if (b.sub(a).cross(c.sub(a)).dot(normal) < 0) {
        for (let i = 0; i < indices.length; i += 3)
          [indices[i + 1], indices[i + 2]] = [indices[i + 2], indices[i + 1]];
      }
      mesh.setIndex(indices);
      return mesh;
    }

    function material(source, mesh) {
      const opacity = source.alpha;
      const result = new T.MeshStandardMaterial({
        vertexColors: mesh.hasAttribute('color'), side: T.DoubleSide,
        opacity, transparent: opacity < 1, roughness: 0.82,
      });
      if (source.diffuseTexture) {
        const original = source.diffuseTexture;
        const texture = new T.CanvasTexture(original.getContext().canvas);
        texture.colorSpace = T.SRGBColorSpace;
        texture.repeat.x = original.uScale;
        texture.offset.x = original.uOffset;
        texture.flipY = true;
        result.map = texture;
        result.emissiveMap = texture;
        result.emissive.setScalar(0.35);
      }
      return result;
    }

    function copy(source, map) {
      const mesh = source.getTotalVertices() ? geometry(source) : null;
      const node = mesh ? new T.Mesh(mesh, material(source.material, mesh)) : new T.Group();
      node.name = source.name;
      node.position.set(...vector(source.position));
      node.rotation.set(...vector(source.rotation), 'YXZ');
      map.set(source, node);
      for (const child of source.getChildMeshes(true)) node.add(copy(child, map));
      return node;
    }

    globalThis.exportBus = async kind => {
      const scene = new Scene(engine);
      scene.useRightHandedSystem = true;
      const { number, name } = network.routes.find(route => route.kind === kind);
      const bus = createBusModel(scene, kind, number, name.split(' — ').at(-1));
      const leaves = bus.root.getChildMeshes().filter(mesh => mesh.name === 'bus/door');
      const closed = leaves.map(leaf => leaf.position.clone());
      bus.set(1 / 3, 0);
      const unlatched = leaves.map(leaf => leaf.position.clone());
      bus.set(1, 0);
      const open = leaves.map(leaf => leaf.position.clone());
      bus.set(0, 0);

      const map = new Map();
      const root = copy(bus.root, map);
      const animations = [];
      for (let i = 0; i < leaves.length; i += 2) {
        const name = i === 0 ? 'passengerFront' : 'passengerRear';
        const tracks = [i, i + 1].map(j => new T.VectorKeyframeTrack(
          map.get(leaves[j]).uuid + '.position', times, [closed[j], unlatched[j], open[j]].flatMap(vector),
        ));
        animations.push(new T.AnimationClip(name, -1, tracks));
      }

      const driver = bus.root.getChildMeshes().find(mesh => mesh.name === 'bus/driver-door');
      const driverClosed = driver.rotation.clone();
      bus.setDriverDoor(1.13);
      const driverOpen = driver.rotation.clone();
      const rotations = [driverClosed, driverOpen].flatMap(rotation =>
        new T.Quaternion().setFromEuler(new T.Euler(...vector(rotation), 'YXZ')).toArray(),
      );
      animations.unshift(new T.AnimationClip('driver', -1, [new T.QuaternionKeyframeTrack(
        map.get(driver).uuid + '.quaternion', [0, 0.6], rotations,
      )]));

      const id = routeBusModel(kind);
      const file = id + '.glb';
      const triangles = bus.root.getChildMeshes().reduce((total, mesh) => total + mesh.getTotalIndices() / 3, 0);
      const glb = await new GLTFExporter().parseAsync(root, { binary: true, animations });
      const bytes = Array.from(new Uint8Array(glb));
      scene.dispose();
      const { length, width, height } = SHAPES[kind];
      return { id, file, dimensionsM: { length, width, height }, triangles, bytes };
    };
  `);
  const build = await Bun.build({ entrypoints: [entry], target: 'browser' });
  if (!build.success) throw new AggregateError(build.logs, 'Could not build the City bus exporter');
  const sourceBundle = await build.outputs[0].text();
  const server = Bun.serve({
    hostname: '127.0.0.1',
    port: 0,
    fetch: req => new URL(req.url).pathname === '/export.js'
      ? new Response(sourceBundle, { headers: { 'Content-Type': 'text/javascript' } })
      : new Response('<script type="module" src="/export.js"></script>', {
          headers: { 'Content-Type': 'text/html' },
        }),
  });
  const browser = await chromium.launch({
    executablePath: process.env.BELL_CHROME_PATH ?? '/usr/bin/google-chrome',
    args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  try {
    const page = await browser.newPage();
    page.on('pageerror', error => console.error(error));
    await page.goto(server.url.href);
    await page.waitForFunction(() => !!globalThis.exportBus);
    const entries = [];
    for (const kind of ['city', 'intercity']) {
      const { bytes, ...bus } = await page.evaluate(kind => globalThis.exportBus(kind), kind);
      const blob = new Uint8Array(bytes);
      await writeFile(new URL(bus.file, assets), blob);
      entries.push({
        id: bus.id,
        dimensionsM: bus.dimensionsM,
        asset: {
          file: bus.file,
          bytes: blob.length,
          sha256: createHash('sha256').update(blob).digest('hex'),
          lod: [{ level: 0, triangles: bus.triangles }],
        },
      });
    }
    await writeFile(new URL('route-buses.json', assets), JSON.stringify(entries, null, 2) + '\n');
  } finally {
    await browser.close();
    server.stop(true);
  }
} finally {
  await rm(temp, { recursive: true, force: true });
}
