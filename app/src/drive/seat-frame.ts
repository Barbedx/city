import { Matrix } from '@babylonjs/core/Maths/math.vector';

const tilt = new Matrix();

/** Seat, wheel, eye and body all follow the shader's axle transform. */
export function seatFrame(m: Matrix, body: Float32Array, world: Matrix): Matrix {
  // The chassis leans independently of the wheel transform. Match the
  // vertex shader, including its 35 cm roll centre.
  const pitch = body[0]!,
    roll = body[1]!,
    lift = body[2]!,
    h = 0.35 - lift;
  Matrix.FromValuesToRef(
    1 - roll * roll,
    roll,
    -pitch * roll,
    0,
    -roll,
    1,
    -pitch,
    0,
    -pitch * roll,
    pitch,
    1 - pitch * pitch,
    0,
    h * roll,
    lift,
    h * pitch,
    1,
    tilt,
  );
  tilt.multiplyToRef(m, world);

  return world;
}
