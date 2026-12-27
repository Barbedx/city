import { createBusOpenings, createOpenings } from './openings.js';
import { addWheels } from './wheels.js';
import { createSceneControls } from './scene.js';
import { applyStatic, getLang, setText, switchLang, t } from './i18n.js';
import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { MeshoptDecoder } from 'meshoptimizer/decoder';
import routeBuses from '../models/route-buses.json';

const $ = id => document.getElementById(id);
applyStatic();
const canvas = document.querySelector('canvas');
const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true });
renderer.toneMapping = T.NeutralToneMapping;
renderer.toneMappingExposure = 0.86;
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(32, 1, 0.03, 100);
const controls = new OrbitControls(camera, canvas);
controls.enablePan = false;
controls.maxPolarAngle = Math.PI * 0.495;
controls.autoRotateSpeed = 1.8;
const env = new T.PMREMGenerator(renderer);
scene.environment = env.fromScene(new RoomEnvironment()).texture;
let dirty = true;
const lighting = createSceneControls(scene, renderer, () => {
  dirty = true;
});
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const catalog = await (await fetch('catalog.json')).json();
const cars = [...catalog.cars, ...routeBuses.map(bus => ({ ...bus, routeBus: true }))];
const model = $('model'),
  lod = $('lod'),
  color = $('color'),
  paint = new T.Color();
let root,
  tickOpenings,
  body,
  bounds,
  car,
  serial = 0;
function reset() {
  dirty = true;
  if (!car) return;
  const { length, height, width } = car.dimensionsM;
  const d = Math.max(length * 1.74, (Math.hypot(length, width) * 1.96) / camera.aspect, height * 3);
  controls.target.set(0, height * 0.47, 0);
  camera.position.set(-0.78, 0.34, -0.62).multiplyScalar(d).add(controls.target);
  controls.minDistance = width * 0.55;
  controls.maxDistance = Math.min(d * 3, 55);
  scene.fog.density = 0.19 / d;
  controls.update();
}
new ResizeObserver(() => {
  const { clientWidth: w, clientHeight: h } = canvas;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h, false);
  reset();
}).observe(canvas);
function factoryPaint() {
  return '#' + new T.Color().setRGB(...car.asset.paintSrgb, T.SRGBColorSpace).getHexString();
}
$('factory').onclick = () => {
  if (car) setPaint(factoryPaint());
};
function setPaint(value) {
  $('factory').disabled = !car || value === factoryPaint();
  dirty = true;
  color.value = value;
  paint.set(value);
  for (const b of $('paints').querySelectorAll('button'))
    b.setAttribute('aria-pressed', b.value === value);
}
for (const value of ['#b82c20', '#ffab29', '#32705f', '#345d9e', '#252630', '#f3f1e7']) {
  const b = document.createElement('button');
  b.style.background = b.value = value;
  b.setAttribute('aria-label', value);
  b.onclick = () => setPaint(value);
  $('paints').insertBefore(b, color);
}
color.oninput = () => setPaint(color.value);
function display() {
  dirty = true;
  if (!body) return;
  const level = lod.selectedIndex;
  if (car.routeBus) {
    body.traverse(mesh => {
      if (mesh.isMesh) mesh.material.wireframe = $('wire').checked;
    });
  } else {
    body.children.forEach((mesh, i) => {
      mesh.visible = i === level;
      mesh.material.wireframe = $('wire').checked;
    });
  }
  bounds.visible = $('box').checked;
  showTriangles();
}
function showTriangles() {
  const count = car.asset.lod[lod.selectedIndex].triangles;
  $('tri').textContent = count.toLocaleString(getLang()) + ' ' + t('triangles');
}
function dispose(group) {
  group.traverse(o => {
    o.geometry?.dispose();
    o.material?.map?.dispose();
    o.material?.dispose();
  });
  scene.remove(group);
}
async function load() {
  const request = ++serial;
  const selected = cars[model.selectedIndex];
  setText($('message'), 'loading');
  const url = 'models/' + selected.asset.file + '?v=' + selected.asset.sha256.slice(0, 12);
  const result = await loader.loadAsync(url);
  if (request !== serial) {
    dispose(result.scene);
    return;
  }
  if (root) dispose(root);
  car = selected;
  history.replaceState(null, '', '#' + car.id);
  const { length, width, height } = car.dimensionsM;
  root = new T.Group();
  scene.add(root);
  body = result.scene;
  root.add(body);
  if (car.routeBus) {
    tickOpenings = createBusOpenings(body, result.animations, camera);
  } else {
    prepareCarBody();
    tickOpenings = createOpenings(root, body, car, camera);
    addWheels(root, car.asset.wheelsM, car.id);
    if (car.id === 'police-duster') addDusterLightbar(root, height);
  }
  root.traverse(o => {
    if (o.isMesh && (!car.routeBus || !o.material.transparent)) o.castShadow = true;
  });
  lighting.fit(car.dimensionsM);
  const shadow = new T.Mesh(
    new T.PlaneGeometry(width * 2, length * 1.6),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader:
        'varying vec2 p;void main(){p=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:
        'varying vec2 p;void main(){gl_FragColor=vec4(.03,.04,.06,.58*(1.-smoothstep(.2,1.,length(p))));}',
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  root.add(shadow);
  bounds = new T.Box3Helper(
    new T.Box3(
      new T.Vector3(-width / 2, 0, -length / 2),
      new T.Vector3(width / 2, height, length / 2),
    ),
    0xe0471b,
  );
  root.add(bounds);
  $('factory').disabled = car.routeBus === true;
  for (const control of $('paints').children) control.disabled = car.routeBus === true;
  if (!car.routeBus) setPaint(factoryPaint());
  lod.replaceChildren(...car.asset.lod.map(({ level }) => new Option('LOD ' + level, level)));
  lod.disabled = car.asset.lod.length === 1;
  $('number').textContent = String(model.selectedIndex + 1).padStart(2, '0') + ' / ' + cars.length;
  $('download').href = url;
  showSpecs();
  display();
  reset();
  delete $('message').dataset.i18n;
  $('message').textContent = '';
}
function addDusterLightbar(group, roofY) {
  // Renault Ukraine fleet front view. Blue on the vehicle's right, red on the left.
  const add = (width, height, depth, x, y, color) => {
    const part = new T.Mesh(
      new T.BoxGeometry(width, height, depth),
      new T.MeshStandardMaterial({ color, roughness: 0.34 }),
    );
    part.position.set(x, roofY + y, -0.32);
    group.add(part);
  };
  add(1.06, 0.042, 0.27, 0, 0.02, 0x252b34);
  add(0.42, 0.06, 0.24, 0.30, 0.066, 0x234da5);
  add(0.42, 0.06, 0.24, -0.30, 0.066, 0xb51d2e);
  add(0.18, 0.06, 0.24, 0, 0.066, 0xc6cbd1);
}
function prepareCarBody() {
  for (const mesh of body.children) {
    const mat = mesh.material;
    mat.roughness = 0.32;
    mat.metalness = 0.28;
    mat.onBeforeCompile = shader => {
      shader.uniforms.lampGlow = lighting.glow;
      shader.uniforms.skyTint = { value: scene.background };
      shader.uniforms.lacquer = { value: paint };
      shader.fragmentShader =
        'uniform vec3 skyTint; uniform float lampGlow; uniform vec3 lacquer;\n' +
        shader.fragmentShader
          .replace(
            '#include <map_fragment>',
            `
        #include <map_fragment>
        // Vertex alpha identifies the part, atlas alpha identifies the surface.
        // Lamp triangles may also contain painted fenders and hood pixels.
        float part=floor(vColor.a*255./16.);
        bool lamp=part==4. || part==5.;
        float sheet=(part==0. || lamp) ? smoothstep(.734,.886,sampledDiffuseColor.a) : 0.;
        diffuseColor.rgb*=mix(vec3(1.),lacquer,sheet);
        if(lamp){
          vec3 bulb=part==4. ? vec3(2.,1.75,1.4) : vec3(1.,.025,.008);
          float lens=smoothstep(.025,.16,part==4. ? sampledDiffuseColor.g : sampledDiffuseColor.r);
          totalEmissiveRadiance+=lampGlow*bulb*(1.-sheet)*lens;
        }
        bool pane=part==1. || (part==0. && sampledDiffuseColor.a<.435);
        diffuseColor.a=1.0;
      `,
          )
          .replace(
            '#include <opaque_fragment>',
            `
        // Reflect a continuous sky gradient across the pane, independent of
        // the normals shared by the low-poly glass and its surrounding trim.
        if(pane){
          vec3 ray=transformDirectionByInverseViewMatrix(normalize(vViewPosition),viewMatrix);
          float sky=smoothstep(-.1,.75,ray.y);
          outgoingLight=vec3(.008,.014,.021)+skyTint*(.05+.18*sky);
        }
        #ifdef DOUBLE_SIDED
        if(!gl_FrontFacing){
          vec3 lining=pane||part==10. ? vec3(.068,.09,.11) : vec3(.022,.026,.032);
          outgoingLight=lining*(.4+.6*abs(normal.y))+.06*outgoingLight;
        }
        #endif
        #include <opaque_fragment>
      `,
          );
    };
  }
}
const carName = car => t(car.id, car.name);
function showSpecs() {
  $('title').textContent = carName(car);
  const { length, width, height } = car.dimensionsM;
  const d = car.driving;
  const measure = (value, unit) => value.toLocaleString(getLang()) + ' ' + t(unit);
  $('data').replaceChildren();
  setText($('spec-note'), car.routeBus ? 'routeBusNote' : 'note');
  for (const [k, v] of [
    [t('length'), measure(length, 'metre')],
    [t('width'), measure(width, 'metre')],
    [t('height'), measure(height, 'metre')],
    ...(d ? [
      [t('mass'), measure(d.mass, 'kilogram')],
      [t('drive'), d.drive.toUpperCase()],
      ['0–' + measure(d.sprint[0], 'kmh'), measure(d.sprint[1], 'second')],
      [t('speed'), measure(d.top, 'kmh')],
    ] : []),
  ]) {
    for (const [tag, value] of [
      ['dt', k],
      ['dd', v],
    ]) {
      const el = document.createElement(tag);
      el.textContent = value;
      $('data').append(el);
    }
  }
}
model.replaceChildren(...cars.map(c => new Option(carName(c), c.id)));
model.value = cars.find(c => c.id === location.hash.slice(1))?.id ?? cars[0].id;
$('lang').onclick = () => {
  switchLang();
  applyStatic();
  for (const [i, option] of Array.from(model.options).entries()) option.text = carName(cars[i]);
  if (car) {
    showSpecs();
    showTriangles();
  }
};
model.onchange = () =>
  load().catch(e => {
    setText($('message'), 'loadError');
    console.error(e);
  });
for (const [id, n] of [
  ['prev', -1],
  ['next', 1],
])
  $(id).onclick = () => {
    model.selectedIndex = (model.selectedIndex + n + cars.length) % cars.length;
    model.onchange();
  };
lod.onchange = $('box').onchange = $('wire').onchange = display;
$('spin').onclick = () => {
  $('spin').setAttribute('aria-pressed', (controls.autoRotate = !controls.autoRotate));
};
$('reset').onclick = reset;
controls.addEventListener('change', () => {
  dirty = true;
});
renderer.setAnimationLoop(now => {
  if (tickOpenings?.(now, lod.selectedIndex, $('wire').checked)) dirty = true;
  if (controls.autoRotate) controls.update();
  if (dirty) {
    renderer.render(scene, camera);
    dirty = false;
  }
});
model.onchange();
