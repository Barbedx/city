import { createSecondaryMotion, motionField, motionQuality, motionTargets } from './secondary-motion.js';

const WRAP = Math.PI * 2;
const TELEPORT_METRES = 0.8;
const INITIAL_WIND = [0, 0, 0];

function zero(entries) {
  for (const { targets } of entries) for (const { target } of targets) target.influence = 0;
}

/** Attaches secondary motion to deformable items while leaving their skin weights and outfit morphs intact. */
export class AvatarDynamics {
  constructor(avatar) {
    this.avatar = avatar;
    this.cached = new WeakMap();
    this.entries = [];
    this.wind = [...INITIAL_WIND];
    this.previous = null;
    this.setQuality(avatar.quality);
  }
  setQuality(name) {
    this.profile = motionQuality(name);
    this.name = name;
    this.motion = createSecondaryMotion(name);
    this.signature = null;
    this.previous = null;
    this.configure(this.avatar.config);
  }
  setWind(wind) {
    this.wind = [wind?.x, wind?.y, wind?.z].map((n) => (Number.isFinite(n) ? Math.max(-9, Math.min(9, n)) : 0));
  }
  configure(config) {
    const signature = ['top', 'outer', 'bottom', 'back', 'hat', 'hair', 'neck']
      .map((slot) => config[slot]?.id)
      .join('|');
    if (signature === this.signature) return;
    this.signature = signature;
    zero(this.entries);
    this.entries = [];
    if (!this.profile.bands) return;
    const avatar = this.avatar,
      B = avatar.lib.B,
      scene = avatar.lib.scene;
    if (!this.nodes) {
      const model = avatar._active.holder.getDescendants(false);
      this.nodes = {
        cloth: model.find((n) => n.name === 'Spine2'),
        hair: model.find((n) => n.name === 'Head'),
      };
    }
    const tightHat = config.hat && !avatar.parts.hat?.[config.hat.id]?.x.loose;
    for (const [slot, items] of Object.entries(avatar.parts)) {
      const owner = slot.replace(/^print(?:back)?_/, '');
      if (owner === 'top' && config.outer) continue;
      const item = config[owner]?.id;
      const part = items[item];
      if (!part) continue;
      for (const mesh of part.meshes) {
        let cached = this.cached.get(mesh);
        if (!cached) this.cached.set(mesh, (cached = new Map()));
        if (!cached.has(this.name)) {
          const points = mesh.getVerticesData(B.VertexBuffer.PositionKind);
          const uv = mesh.getVerticesData(B.VertexBuffer.UVKind);
          const field = points && motionField(slot, item, mesh.material?.name, points, uv, avatar._active.info.height);
          if (!field) {
            cached.set(this.name, null);
            continue;
          }
          const manager = (mesh.morphTargetManager ??= new B.MorphTargetManager(scene));
          manager.enableTextureStorage = true;
          const normals = mesh.getVerticesData(B.VertexBuffer.NormalKind);
          manager.areUpdatesFrozen = true;
          const targets = motionTargets(field, points, this.profile).map(({ index, positions }) => {
            const target = new B.MorphTarget(`secondary_${this.name}_${index}`, 0, scene);
            target.setPositions(positions);
            if (normals) target.setNormals(normals);
            manager.addTarget(target);
            return { index, target };
          });
          manager.areUpdatesFrozen = false;
          cached.set(this.name, { kind: field.group, targets });
        }
        const entry = cached.get(this.name);
        if (!entry) continue;
        const restrained = entry.kind === 'hair' && tightHat;
        const freeTips = ['long', 'wavy', 'ponytail', 'pigtails'].includes(item);
        this.entries.push({ ...entry, strength: restrained ? (freeTips ? 0.38 : 0.08) : 1 });
      }
    }
  }
  step(dt) {
    if (!this.entries.length || !(dt > 0)) return;
    const avatar = this.avatar,
      root = avatar.root;
    if (!root.isEnabled() || !avatar._active.holder.isEnabled()) {
      this.reset();
      return;
    }
    const p = root.computeWorldMatrix(true).getTranslation();
    const sample = (node) => node?.computeWorldMatrix(true).getTranslation() ?? p;
    const now = { root: p, heading: avatar.heading, cloth: sample(this.nodes.cloth), hair: sample(this.nodes.hair) };
    const last = this.previous;
    this.previous = now;
    if (!last) return;
    const travel = Math.hypot(p.x - last.root.x, p.y - last.root.y, p.z - last.root.z);
    if (travel > TELEPORT_METRES || dt > 0.3) {
      this.reset();
      return;
    }
    const sin = Math.sin(now.heading),
      cos = Math.cos(now.heading);
    const xSign = avatar.lib.scene.useRightHandedSystem ? 1 : -1;
    const local = (x, y, z) => [xSign * (x * cos - z * sin), y, x * sin + z * cos];
    const speed = avatar._active.info.clips[avatar.clip]?.root_speed_mps ?? 0;
    const inPlace = travel / dt < 0.2 ? speed * avatar.speed : 0;
    const v = (key) => {
      const a = now[key],
        b = last[key];
      const localV = local((a.x - b.x) / dt, (a.y - b.y) / dt, (a.z - b.z) / dt);
      localV[2] += inPlace;
      return localV;
    };
    const headingChange = now.heading - last.heading;
    this.motion.step(
      Math.min(dt, 0.1),
      { cloth: v('cloth'), hair: v('hair') },
      local(...this.wind),
      Math.max(-2, Math.min(2, (-xSign * (headingChange - Math.round(headingChange / WRAP) * WRAP) * 0.17) / dt)),
      Math.max(0.1, root.scaling.y),
    );
    for (const { kind, strength, targets } of this.entries) {
      const pose = this.motion.state[kind].pose;
      for (const { index, target } of targets) {
        const value = pose[index] * strength;
        target.influence = Math.abs(value) > 0.001 ? value : 0;
      }
    }
  }
  reset() {
    if (!this.previous) return;
    this.previous = null;
    this.motion.reset();
    zero(this.entries);
  }
}
