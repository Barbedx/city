// Small, closed silhouettes measured from the USD payloads, not decimated sheets.
// All dimensions in metres. The same local origins are used by the near models.

const dark = 0x292e33,
  steel = 0x939da3,
  white = 0xe6e6df,
  wood = 0xac815b;
const yellow = 0xe3ac37,
  red = 0xc44532,
  teal = 0x148da7;

export function silhouette(name: string) {
  const xyz: number[] = [],
    rgb: number[] = [],
    faces: number[] = [];
  function box(colour: number, x: number, y: number, z: number, w: number, h: number, d: number) {
    const first = xyz.length / 3;
    for (let k = 0; k < 8; k++) {
      xyz.push(x + (k & 1 ? w : -w) / 2, y + (k & 2 ? h : -h) / 2, z + (k & 4 ? d : -d) / 2);
      for (const shift of [16, 8, 0]) rgb.push(((colour >> shift) & 255) / 255);
    }
    for (const [a, b, c, d] of [
      [0, 2, 3, 1],
      [4, 5, 7, 6],
      [0, 1, 5, 4],
      [2, 6, 7, 3],
      [0, 4, 6, 2],
      [1, 3, 7, 5],
    ] as const)
      faces.push(first + a, first + b, first + c, first + a, first + c, first + d);
  }
  switch (name) {
    case 'compressor':
      box(white, -0.04, 0.39, 0, 1.52, 0.5, 0.5);
      for (const x of [-0.55, 0.49]) box(white, x, 0.075, 0, 0.14, 0.15, 0.38);
      box(dark, -0.24, 0.8, 0, 0.87, 0.35, 0.37);
      box(steel, -0.28, 1, 0, 0.4, 0.34, 0.34);
      box(dark, 0.34, 0.75, 0, 0.27, 0.24, 0.24);
      break;
    case 'floor-jack':
      box(dark, 0, 0.045, 0, 0.56, 0.09, 0.28);
      box(yellow, 0.04, 0.108, 0, 0.46, 0.065, 0.17);
      box(dark, -0.26, 0.58, 0, 0.035, 1.04, 0.035);
      box(dark, -0.26, 1.095, 0, 0.04, 0.04, 0.16);
      break;
    case 'tire-changer':
      box(teal, 0.04, 0.11, 0, 1.14, 0.22, 0.8);
      box(teal, -0.22, 0.94, -0.1, 0.42, 1.68, 0.55);
      box(dark, 0.49, 0.36, 0, 0.15, 0.36, 0.15);
      box(dark, 0.49, 0.57, 0, 0.39, 0.09, 0.39);
      for (const y of [0.58, 1.47]) box(steel, -0.21, y, -0.26, 0.99, 0.1, 0.13);
      box(dark, -0.22, 1.38, 0.35, 0.14, 0.15, 0.63);
      break;
    case 'tool-cart':
      box(dark, 0, 0.14, 0, 0.76, 0.28, 0.8);
      box(steel, 0, 0.94, 0, 0.84, 1.34, 0.82);
      box(yellow, 0, 0.95, 0, 0.87, 0.98, 0.66);
      box(dark, 0, 1.59, 0, 0.81, 0.19, 0.73);
      break;
    case 'generator':
      box(dark, 0, 0.22, 0, 0.64, 0.39, 0.44);
      box(red, 0, 0.47, 0, 0.64, 0.115, 0.46);
      for (const x of [-0.32, 0.32])
        for (const z of [-0.235, 0.235]) box(steel, x, 0.27, z, 0.035, 0.54, 0.035);
      for (const z of [-0.235, 0.235]) box(steel, 0, 0.53, z, 0.68, 0.032, 0.035);
      break;
    case 'ibc':
      box(dark, 0, 0.085, 0, 1.04, 0.17, 1.24);
      box(white, 0, 0.65, 0, 1, 1.02, 1.2);
      box(red, 0, 1.175, 0, 0.17, 0.05, 0.17);
      for (const x of [-0.5, 0.5])
        for (const z of [-0.6, 0.6]) box(steel, x, 0.66, z, 0.04, 1, 0.04);
      break;
    case 'pallet-jack':
      for (const x of [-0.24, 0.24]) box(red, x, 0.07, 0.13, 0.15, 0.09, 1.36);
      box(red, 0, 0.19, -0.58, 0.58, 0.23, 0.32);
      box(dark, 0, 0.12, -0.72, 0.18, 0.24, 0.19);
      box(red, 0, 0.71, -0.69, 0.05, 0.96, 0.05);
      box(red, 0, 1.21, -0.69, 0.39, 0.1, 0.06);
      break;
    case 'cargo':
      box(wood, 0, 0.059, 0, 0.9, 0.118, 0.9);
      for (const y of [0.21, 0.405]) box(0xc49568, 0, y, 0, 0.89, 0.186, 0.89);
      break;
    case 'pallet':
      box(wood, 0, 0.178, 0, 1.2, 0.061, 0.79);
      for (const x of [-0.52, 0, 0.52]) box(wood, x, 0.074, 0, 0.14, 0.148, 0.79);
      break;
    case 'crate':
      box(0x318657, 0, 0.118, 0, 0.59, 0.236, 0.39);
      box(0x1d5937, 0, 0.244, 0, 0.6, 0.018, 0.4);
      break;
    case 'coffee':
      box(0x343942, 0, 0.91, 0, 0.76, 1.82, 0.79);
      box(dark, 0.381, 1, 0, 0.02, 1.4, 0.58);
      box(0x4aa2b8, 0.398, 1.25, 0, 0.02, 0.32, 0.44);
      break;
    case 'fridge':
      box(white, 0, 0.43, 0, 0.43, 0.86, 0.47);
      box(dark, 0.216, 0.43, 0, 0.02, 0.8, 0.45);
      for (const y of [0.25, 0.45, 0.65]) box(steel, 0.228, y, 0, 0.01, 0.016, 0.38);
      break;
    case 'snacks':
      box(white, 0, 0.92, 0, 0.9, 1.84, 0.75);
      box(dark, 0.451, 1.14, 0.1, 0.024, 1.3, 0.5);
      box(dark, 0.451, 1.18, -0.26, 0.024, 0.69, 0.14);
      box(dark, 0.451, 0.33, 0.1, 0.024, 0.21, 0.41);
      for (const y of [0.73, 0.99, 1.25, 1.51]) box(steel, 0.47, y, 0.1, 0.015, 0.021, 0.5);
      break;
    default:
      throw Error(name);
  }
  return { xyz: new Float32Array(xyz), rgb: new Float32Array(rgb), faces: new Uint32Array(faces) };
}
