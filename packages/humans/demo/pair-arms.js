import { contactSeconds, pairContact } from '../babylon/pair-contact.js';

const position = (node) => node.computeWorldMatrix(true).getTranslation();

// Rotate in the joint's parent frame: the GLB conversion above the skeleton mirrors X.
function aim(B, joint, child, goal) {
  const inverse = B.Matrix.Invert(joint.parent.computeWorldMatrix(true));
  const local = (point) => B.Vector3.TransformCoordinates(point, inverse).subtract(joint.position).normalize();
  const q = B.Quaternion.Identity();
  B.Quaternion.FromUnitVectorsToRef(local(position(child)), local(goal), q);
  joint.rotationQuaternion = q.multiply(joint.rotationQuaternion);
  joint.computeWorldMatrix(true);
}

function arm(actor, left) {
  const B = actor.lib.B,
    V = B.Vector3;
  const nodes = actor._active.holder.getChildTransformNodes(false);
  const bone = (suffix) => nodes.find((node) => node.name === (left ? 'Left' : 'Right') + suffix);
  const upper = bone('Arm'),
    lower = bone('ForeArm'),
    wrist = bone('Hand'),
    middle = bone('Middle1');
  const world = (x, y, z) => V.TransformCoordinates(new V(-x, y, z), actor.root.getWorldMatrix());
  return (target, kind) => {
    const { x, y, z, weight } = target;
    const a = position(upper),
      b = position(lower),
      c = position(wrist);
    const u = V.Distance(a, b),
      v = V.Distance(b, c);
    const palm = world(x, y, z);
    const high = kind === 'highFive';
    const length = V.Distance(c, position(middle)) * 0.72;
    const goal = world(x, y - (high ? length : 0), z - (high ? 0 : length));
    const axis = V.Lerp(c, goal, weight).subtract(a);
    const d = Math.max(Math.abs(u - v) + 0.0001, Math.min(u + v - 0.0001, axis.length()));
    axis.normalize();
    const along = (u * u - v * v + d * d) / (2 * d);
    const pole =
      kind === 'linked'
        ? world(left ? 0.32 : -0.32, a.y - 0.45, 0.12).subtract(a)
        : world(left ? 0.5 : -0.5, a.y - 0.5, -0.15).subtract(a);
    pole.subtractInPlace(axis.scale(V.Dot(axis, pole))).normalize();
    const elbow = a.add(axis.scale(along)).add(pole.scale(Math.sqrt(Math.max(0, u * u - along * along))));
    const turn = upper.rotationQuaternion.clone();
    aim(B, upper, lower, elbow);
    B.Quaternion.SlerpToRef(turn, upper.rotationQuaternion, weight, upper.rotationQuaternion);
    upper.computeWorldMatrix(true);
    aim(B, lower, wrist, a.add(axis.scale(d)));
    wrist.parent.computeWorldMatrix(true);
    aim(B, wrist, middle, V.Lerp(position(middle), palm, weight));
  };
}

export function contactScene(first, second, kind, gap) {
  const linked = kind === 'linked';
  const people = [first, second].map((actor) => ({
    actor,
    height: actor._active.info.height,
    left: arm(actor, true),
    right: arm(actor, false),
  }));
  let seconds = 0;
  return (dt) => {
    seconds += dt;
    const t = linked ? seconds : seconds % contactSeconds;
    for (const [i, person] of people.entries()) {
      const side = i === 0 ? -1 : 1;
      const { actor, height } = person;
      const pose = pairContact(
        kind,
        t,
        height,
        people[1 - i].height,
        linked ? side * gap : 0,
        0,
        linked ? 0 : gap,
        i === 0,
      );
      actor.root.position.set(side * (gap / 2 - pose.forward), 0, -side * pose.lateral);
      actor.root.computeWorldMatrix(true);
      for (const target of [pose.target, pose.secondTarget]) {
        if (target?.weight) (target.left ? person.left : person.right)(target, kind);
      }
    }
  };
}
