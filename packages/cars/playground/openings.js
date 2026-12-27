import * as T from 'three';
import { layout } from './panels.js';
import { splitShell } from './cut.js';
import { inserts } from './interior.js';
import { setText } from './i18n.js';

function openingControls(keys, doors, states) {
  const panel = document.getElementById('openings');
  panel.replaceChildren();
  function button(id, action) {
    const el = document.createElement('button');
    el.id = id;
    el.onclick = action;
    panel.append(el);
    return el;
  }
  const buttons = keys.map((key, i) =>
    button(key, () => {
      states[i].target = !states[i].target;
      update();
    }),
  );
  const doorStates = states.slice(0, doors);
  const all =
    doors > 1
      ? button('doors', () => {
          const open = !doorStates.every(s => s.target);
          for (const s of doorStates) s.target = open;
          update();
        })
      : null;
  const close = button('closeAll', () => {
    for (const s of states) s.target = false;
    update();
  });
  buttons.forEach(b => setText(b, b.id));
  setText(close, 'closeAll');
  function update() {
    buttons.forEach((b, i) => b.setAttribute('aria-pressed', states[i].target));
    if (all)
      setText(all, doorStates.every(s => s.target) ? 'closeDoors' : 'openDoors');
    close.disabled = !states.some(s => s.target);
  }
  update();
}

const smooth = t => t * t * (3 - 2 * t);

export function createOpenings(root, body, car, camera) {
  const profile = layout(car),
    { parts, doors } = profile;
  const compact = car.dimensionsM.length < 3;
  camera.zoom = 1;
  camera.updateProjectionMatrix();
  const states = parts.map(() => ({ target: false, t: 0 }));
  const cache = new Map();
  openingControls(parts.map(({ key }) => key), doors, states);
  let cabin, active, previous, lastWire;
  function build(mesh) {
    const group = new T.Group();
    const chunks = splitShell(mesh.geometry, parts);
    const material = mesh.material.clone();
    material.onBeforeCompile = mesh.material.onBeforeCompile;
    material.side = T.DoubleSide;
    const fixed = new T.Mesh(chunks.pop(), material);
    group.add(fixed);
    const joints = parts.map(({ pivot }, i) => {
      const joint = new T.Group();
      joint.position.set(...pivot);
      const surface = new T.Mesh(chunks[i], material);
      surface.position.copy(joint.position).negate();
      joint.add(surface);
      group.add(joint);
      return joint;
    });
    group.traverse(o => {
      if (o.isMesh) o.castShadow = true;
    });
    root.add(group);
    return { group, joints, material };
  }
  return function tick(now, level, wire) {
    const moving = states.some(s => s.t !== Number(s.target));
    const dt = moving ? Math.min(0.2, (now - (previous ?? now - 16)) / 1000) : 0;
    previous = now;
    if (moving)
      for (const s of states)
        s.t = T.MathUtils.clamp(s.t + ((s.target ? 1 : -1) * dt) / 0.62, 0, 1);
    const open = states.some(s => s.t > 0);
    if (moving && (compact || car.id === 'jimny')) {
      const t = Math.max(...states.map(s => s.t));
      camera.zoom = 1 - (compact ? 0.26 : 0.13) * t * t * (3 - 2 * t);
      camera.updateProjectionMatrix();
    }
    if (!open && !active) return false;
    if (!moving && active && cache.get(level) === active && lastWire === wire) return false;
    body.visible = !open;
    if (active) active.group.visible = false;
    if (!open) {
      active = null;
      cabin.group.visible = false;
      return true;
    }
    if (!cabin) {
      cabin = inserts(profile, car.propulsion === 'electric');
      root.add(cabin.group);
    }
    cabin.group.visible = true;
    cabin.engine.visible = parts.some((p, i) => p.key === 'hood' && states[i].t > 0);
    cabin.cargo.visible = parts.some((p, i) => p.key === 'boot' && states[i].t > 0);
    if (!cache.has(level)) cache.set(level, build(body.children[level]));
    active = cache.get(level);
    active.group.visible = true;
    active.material.wireframe = wire;
    if (lastWire !== wire) {
      cabin.group.traverse(o => {
        if (o.isMesh) o.material.wireframe = wire;
      });
      lastWire = wire;
    }
    active.joints.forEach((joint, i) => {
      const { t } = states[i];
      const { axis, angle, pivot, slide } = parts[i];
      if (slide) {
        joint.position.set(
          pivot[0] + slide[0] * smooth(Math.min(1, t * 3)),
          pivot[1],
          pivot[2] + slide[1] * smooth(t),
        );
      } else {
        joint.rotation[axis] = angle * smooth(t);
      }
    });
    return moving;
  };
}

// The scheduled buses already have real cutouts, interiors and independent door clips.
export function createBusOpenings(body, clips, camera) {
  camera.zoom = 1;
  camera.updateProjectionMatrix();
  const states = clips.map(() => ({ target: false, t: 0 }));
  openingControls(clips.map(clip => clip.name), clips.length, states);
  const mixer = new T.AnimationMixer(body);
  const actions = clips.map(clip => {
    const action = mixer.clipAction(clip).play();
    action.paused = true;
    return action;
  });
  let previous;
  return now => {
    const dt = Math.min(0.2, (now - (previous ?? now - 16)) / 1000);
    previous = now;
    if (!states.some(state => state.t !== Number(state.target))) return false;
    states.forEach((state, i) => {
      state.t = T.MathUtils.clamp(state.t + ((state.target ? 1 : -1) * dt) / 0.62, 0, 1);
      actions[i].time = clips[i].duration * state.t;
    });
    mixer.update(0);
    return true;
  };
}
