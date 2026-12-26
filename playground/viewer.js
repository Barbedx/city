import { createSceneControls } from "./scene.js";
import * as T from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { MeshoptDecoder } from "meshoptimizer/decoder";

const $ = (id) => document.getElementById(id);
const canvas = document.querySelector("canvas");
const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true });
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
const { cars } = await (await fetch("catalog.json")).json();
const model = $("model"),
  lod = $("lod"),
  color = $("color"),
  paint = new T.Color();
let root,
  body,
  bounds,
  car,
  serial = 0;
function reset() {
  dirty = true;
  if (!car) return;
  const { length, height, width } = car.dimensionsM;
  const d = Math.max(
    length * 1.74,
    (Math.hypot(length, width) * 1.96) / camera.aspect,
    height * 3,
  );
  controls.target.set(0, height * 0.47, 0);
  camera.position
    .set(-0.78, 0.34, -0.62)
    .multiplyScalar(d)
    .add(controls.target);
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
function wheels(spec) {
  for (const { x, z, radius: r, width: w } of Object.values(spec)) {
    for (const side of [-1, 1]) {
      const rim = new T.MeshStandardMaterial({
        color: 0xbac1c8,
        metalness: 0.7,
        roughness: 0.36,
      });
      for (let i = 0; i < 8; i++) {
        const angle = (i * Math.PI) / 4;
        const spoke = new T.Mesh(
          new T.BoxGeometry(0.012, r * 0.36, r * 0.074),
          rim,
        );
        spoke.position.set(
          side * (x + w / 2 + 0.006),
          r + Math.cos(angle) * r * 0.35,
          z + Math.sin(angle) * r * 0.35,
        );
        spoke.rotation.x = angle;
        root.add(spoke);
      }
      for (const [radius, depth, tint] of [
        [r, w, 0x1c1c20],
        [r * 0.63, w + 0.005, 0x9fa6aa],
        [r * 0.46, w + 0.01, 0x394048],
        [r * 0.22, w + 0.015, 0xb9bdbe],
      ]) {
        const mesh = new T.Mesh(
          new T.CylinderGeometry(radius, radius, depth, 40),
          new T.MeshStandardMaterial({
            color: tint,
            metalness: radius === r ? 0 : 0.6,
          }),
        );
        mesh.rotation.z = Math.PI / 2;
        mesh.position.set(side * x, r, z);
        root.add(mesh);
      }
    }
  }
}
function setPaint(value) {
  dirty = true;
  color.value = value;
  paint.set(value);
  for (const b of $("paints").querySelectorAll("button"))
    b.setAttribute("aria-pressed", b.value === value);
}
for (const value of [
  "#b82c20",
  "#ffab29",
  "#32705f",
  "#345d9e",
  "#252630",
  "#f3f1e7",
]) {
  const b = document.createElement("button");
  b.style.background = b.value = value;
  b.setAttribute("aria-label", value);
  b.onclick = () => setPaint(value);
  $("paints").insertBefore(b, color);
}
color.oninput = () => setPaint(color.value);
function display() {
  dirty = true;
  if (!body) return;
  const level = lod.selectedIndex;
  body.children.forEach((mesh, i) => {
    mesh.visible = i === level;
    mesh.material.wireframe = $("wire").checked;
  });
  bounds.visible = $("box").checked;
  $("tri").textContent =
    car.asset.lod[level].triangles.toLocaleString("uk") + " трикут.";
}
function dispose(group) {
  group.traverse((o) => {
    o.geometry?.dispose();
    o.material?.map?.dispose();
    o.material?.dispose();
  });
  scene.remove(group);
}
async function load() {
  const request = ++serial;
  const selected = cars[model.selectedIndex];
  $("message").textContent = "Завантаження…";
  const url =
    "models/" +
    selected.asset.file +
    "?v=" +
    selected.asset.sha256.slice(0, 12);
  const result = await loader.loadAsync(url);
  if (request !== serial) {
    dispose(result.scene);
    return;
  }
  if (root) dispose(root);
  car = selected;
  history.replaceState(null, "", "#" + car.id);
  const { length, width, height } = car.dimensionsM;
  root = new T.Group();
  scene.add(root);
  body = result.scene;
  root.add(body);
  for (const mesh of body.children) {
    const mat = mesh.material;
    mat.roughness = 0.42;
    mat.metalness = 0.18;
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.lampGlow = lighting.glow;
      shader.uniforms.skyTint = { value: scene.background };
      shader.uniforms.lacquer = { value: paint };
      shader.fragmentShader =
        "uniform vec3 skyTint; uniform float lampGlow; uniform vec3 lacquer;\n" +
        shader.fragmentShader
          .replace(
            "#include <map_fragment>",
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
            "#include <opaque_fragment>",
            `
        // Reflect a continuous sky gradient across the pane, independent of
        // the normals shared by the low-poly glass and its surrounding trim.
        if(pane){
          vec3 ray=transformDirectionByInverseViewMatrix(normalize(vViewPosition),viewMatrix);
          float sky=smoothstep(-.1,.75,ray.y);
          outgoingLight=vec3(.008,.014,.021)+skyTint*(.05+.18*sky);
        }
        #include <opaque_fragment>
      `,
          );
    };
  }
  wheels(car.asset.wheelsM);
  root.traverse((o) => {
    if (o.isMesh) o.castShadow = true;
  });
  lighting.fit(car.dimensionsM);
  const shadow = new T.Mesh(
    new T.PlaneGeometry(width * 2, length * 1.6),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader:
        "varying vec2 p;void main(){p=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
      fragmentShader:
        "varying vec2 p;void main(){gl_FragColor=vec4(.03,.04,.06,.58*(1.-smoothstep(.2,1.,length(p))));}",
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
  setPaint(
    "#" +
      new T.Color()
        .setRGB(...car.asset.paintSrgb, T.SRGBColorSpace)
        .getHexString(),
  );
  lod.replaceChildren(
    ...car.asset.lod.map(({ level }) => new Option("LOD " + level, level)),
  );
  $("number").textContent =
    String(model.selectedIndex + 1).padStart(2, "0") + " / " + cars.length;
  $("title").textContent = car.name;
  $("download").href = url;
  const d = car.driving;
  $("data").replaceChildren();
  for (const [k, v] of [
    ["Довжина", length + " м"],
    ["Ширина", width + " м"],
    ["Висота", height + " м"],
    ["Маса", d.mass + " кг"],
    ["Привід", d.drive.toUpperCase()],
    ["0–" + d.sprint[0] + " км/год", d.sprint[1] + " с"],
    ["Макс. швидкість", d.top + " км/год"],
  ]) {
    for (const [tag, value] of [
      ["dt", k],
      ["dd", v],
    ]) {
      const el = document.createElement(tag);
      el.textContent = value;
      $("data").append(el);
    }
  }
  display();
  reset();
  $("message").textContent = "";
}
model.replaceChildren(...cars.map((c) => new Option(c.name, c.id)));
model.value =
  cars.find((c) => c.id === location.hash.slice(1))?.id ?? cars[0].id;
model.onchange = () =>
  load().catch((e) => {
    $("message").textContent = "Помилка завантаження";
    console.error(e);
  });
for (const [id, n] of [
  ["prev", -1],
  ["next", 1],
])
  $(id).onclick = () => {
    model.selectedIndex = (model.selectedIndex + n + cars.length) % cars.length;
    model.onchange();
  };
lod.onchange = $("box").onchange = $("wire").onchange = display;
$("spin").onclick = () => {
  $("spin").setAttribute(
    "aria-pressed",
    (controls.autoRotate = !controls.autoRotate),
  );
};
$("reset").onclick = reset;
controls.addEventListener("change", () => {
  dirty = true;
});
renderer.setAnimationLoop(() => {
  if (controls.autoRotate) controls.update();
  if (dirty) {
    renderer.render(scene, camera);
    dirty = false;
  }
});
model.onchange();
