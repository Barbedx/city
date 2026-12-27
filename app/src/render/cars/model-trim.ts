// Grille and tail sections measured from the catalogue shells, in metres.
// Keep fittings out of the registration rectangles so their atlas stays legible.
import { corollaNose } from './corolla-trim';
import type { Fittings } from './car-fittings';
import { Fascia, RUBBER, BRIGHT } from './fascia';

function classic(mesh: Fittings, id: string) {
  if (id === 'vaz2101') {
    const nose = new Fascia(mesh, 0.633, -1.966, 0, 0);
    nose.grille(0.499, 0.499, 0.164, 7, false, 'chrome');
    mesh.box('gloss', 0x99142a, 0, 0.634, -1.991, 0.044, 0.074, 0.02);
    new Fascia(mesh, 0.731, 2.008, 0.085, -0.04).blade(0.648, 0, 0.014, 0.019, 'chrome', BRIGHT);
    for (const s of [-1, 1]) {
      mesh.box('trim', RUBBER, s * 0.453, 0.43, -2.006, 0.053, 0.168, 0.058);
      mesh.box('trim', RUBBER, s * 0.453, 0.391, 2.006, 0.053, 0.158, 0.058);
    }
  } else if (id === 'vaz2104') {
    const nose = new Fascia(mesh, 0.772, -2.185, 0, -0.08);
    nose.grille(0.377, 0.377, 0.189, 5, false, 'trim', RUBBER);
    mesh.box('chrome', BRIGHT, 0, 0.773, -2.21, 0.06, 0.081, 0.017);
    mesh.box('gloss', 0x142232, 0, 0.773, -2.22, 0.047, 0.067, 0.01);
    new Fascia(mesh, 0.893, 2.048, 0.08, 0.45).blade(0.53, 0, 0.041, 0.018, 'trim', RUBBER);
  } else if (id === 'vaz2107') {
    new Fascia(mesh, 0.798, 2.018, 0.081, -0.03).blade(0.712, 0, 0.021, 0.017, 'chrome', BRIGHT);
    for (const s of [-1, 1]) {
      mesh.box('trim', RUBBER, s * 0.526, 0.458, -2.026, 0.33, 0.045, 0.052);
      mesh.box('trim', RUBBER, s * 0.526, 0.436, 2.047, 0.33, 0.045, 0.044);
    }
  } else if (id === 'samara') {
    const nose = new Fascia(mesh, 0.608, -1.903, 0, 0.38);
    nose.grille(0.331, 0.331, 0.13, 3, false, 'trim', RUBBER);
    mesh.box('chrome', BRIGHT, 0, 0.61, -1.93, 0.041, 0.056, 0.014);
    new Fascia(mesh, 0.779, 1.922, 0, 0.18).blade(0.668, 0, 0.028, 0.058, 'trim', RUBBER);
  } else if (id === 'tavria') {
    mesh.box('trim', RUBBER, 0, 0.453, -1.741, 0.55, 0.13, 0.19);
    new Fascia(mesh, 0.726, -1.806, 0.12, 0.59).grille(
      0.337,
      0.32,
      0.147,
      4,
      false,
      'trim',
      RUBBER,
    );
    new Fascia(mesh, 0.913, 1.783, 0.106, 0.08).blade(0.587, 0, 0.033, 0.02, 'trim', RUBBER);
  } else if (id === 'nexia') {
    const nose = new Fascia(mesh, 0.654, -2.104, 0.49, 0.5);
    nose.grille(0.322, 0.236, 0.127, 13, true, 'trim');
    nose.medallion(0.058, 0.034);
    new Fascia(mesh, 0.708, 2.109, 0.06, 0.11).blade(0.382, 0, 0.026, 0.015, 'chrome', BRIGHT);
  } else if (id === 'passat-b3') {
    // Smooth closed nose, with the intake below the bumper.
    new Fascia(mesh, 0.68, -2.211, 0.2, 1.12).medallion(0.089, 0.069);
    new Fascia(mesh, 0.31, -2.254, 0.235, -0.81).grille(
      0.529,
      0.504,
      0.077,
      1,
      false,
      'trim',
      RUBBER,
    );
    new Fascia(mesh, 0.953, 2.262, 0.12, 0.13).blade(0.698, 0, 0.015, 0.013, 'trim', RUBBER);
  }
}

function minibuses(mesh: Fittings, id: string) {
  if (id === 'gazelle') {
    new Fascia(mesh, 0.698, -2.388, 0.24, 0.25).grille(
      0.427,
      0.423,
      0.157,
      9,
      true,
      'trim',
      RUBBER,
    );
    new Fascia(mesh, 0.698, -2.388, 0.24, 0.25).blade(0.42, 0, 0.014, 0.023, 'chrome', BRIGHT);
    for (const s of [-1, 1]) {
      mesh.box('gloss', 0xff8323, s * 0.53, 1.887, -0.88, 0.108, 0.042, 0.084);
      mesh.box('trim', RUBBER, s * 0.284, 1.019, 2.345, 0.416, 0.047, 0.073);
    }
  } else if (id === 'bogdan') {
    for (const s of [-1, 1]) mesh.box('trim', RUBBER, s * 0.841, 0.51, -3.736, 0.386, 0.216, 0.036);
    new Fascia(mesh, 0.787, -3.713, 0, 0.141).grille(0.528, 0.528, 0.15, 4, false, 'trim', RUBBER);
    new Fascia(mesh, 1.128, 3.713, 0, 0).grille(0.713, 0.713, 0.281, 4, false, 'trim', RUBBER);
    mesh.box('trim', RUBBER, 0, 2.254, -3.304, 1.92, 0.17, 0.145);
    mesh.box('gloss', 0x25323b, 0, 2.256, -3.381, 1.857, 0.121, 0.02);
    for (const s of [-1, 1]) {
      mesh.box('gloss', 0xff922c, s * 0.957, 2.318, -3.285, 0.122, 0.042, 0.084);
      mesh.box('rearLamp', 0xe72026, s * 0.943, 2.363, 3.628, 0.178, 0.066, 0.059);
      mesh.box('trim', RUBBER, s * 1.168, 0.82, 0.055, 0.022, 0.052, 7.19);
    }
  }
}

export function modelTrim(mesh: Fittings, id: string) {
  classic(mesh, id);
  minibuses(mesh, id);
  switch (id) {
    case 'octavia':
    case 'octavia-combi':
    case 'enyaq': {
      const tour = id === 'octavia',
        ev = id === 'enyaq';
      const nose = tour
        ? new Fascia(mesh, 0.645, -2.172, 0.28, 0.442)
        : ev
          ? new Fascia(mesh, 0.747, -2.32, 0.16, 0.34)
          : new Fascia(mesh, 0.635, -2.321, 0.16, 0.34);
      if (tour) nose.grille(0.315, 0.272, 0.157, 15, true, 'trim');
      else if (ev) nose.grille(0.454, 0.412, 0.234, 19, true, 'gloss');
      else nose.grille(0.366, 0.302, 0.163, 17, true, 'trim');
      const badge = tour
        ? new Fascia(mesh, 0.728, -2.145, 0.27, 0.54)
        : ev
          ? new Fascia(mesh, 0.869, -2.281, 0.16, 0.39)
          : new Fascia(mesh, 0.719, -2.294, 0.16, 0.45);
      badge.medallion(0.046, 0.044, tour ? 0x104336 : RUBBER);
      if (tour)
        new Fascia(mesh, 0.925, 2.158, 0.23, 0.04).blade(0.359, 0, 0.02, 0.018, 'chrome', BRIGHT);
      else {
        const tail = ev
          ? new Fascia(mesh, 0.93, 2.329, 0.119, 0.087)
          : new Fascia(mesh, 0.913, 2.329, 0.132, 0.21);
        tail.blade(0.38, 0, 0.016, 0.018, 'chrome', BRIGHT);
        tail.medallion(0.041, 0.041);
      }
      break;
    }
    case 'jimny': {
      const nose = new Fascia(mesh, 0.797, -1.741, 0.049, 0.043);
      nose.grille(0.372, 0.372, 0.236, 4, true, 'trim', RUBBER);
      for (const x of [-0.22, -0.073, 0.073, 0.22])
        mesh.box('trim', 0x32353a, x, 0.797, -1.752, 0.068, 0.229, 0.034);
      nose.medallion(0.046, 0.051);
      for (const s of [-1, 1])
        mesh.box('trim', RUBBER, s * 0.51, 0.514, 1.786, 0.452, 0.163, 0.048);
      new Fascia(mesh, 0.93, 1.912, 0, 0).medallion(0.095, 0.095);
      break;
    }
    case 'smart': {
      const nose = new Fascia(mesh, 0.608, -1.352, 0.203, 0.27);
      nose.grille(0.371, 0.293, 0.165, 17, true, 'gloss', RUBBER);
      nose.medallion(0.063, 0.064);
      new Fascia(mesh, 0.81, 1.354, 0.123, 0.064).blade(0.412, 0, 0.025, 0.02, 'trim', RUBBER);
      break;
    }
    case 'inster': {
      const nose = new Fascia(mesh, 0.915, -1.854, 0.154, 0.63);
      nose.blade(0.566, 0, 0.045, 0.022, 'gloss', RUBBER);
      const rear = new Fascia(mesh, 1.028, 1.896, 0.144, 0.086);
      rear.blade(0.61, 0, 0.088, 0.011, 'gloss', RUBBER);
      for (const s of [-1, 1]) {
        for (let i = 0; i < 5; i++) {
          const x = s * (0.255 + i * 0.067);
          nose.strip(x - 0.019, x + 0.019, -0.015, 0.015, 0.026, 0.026, 'frontLamp', 0xd6f6ff);
          rear.strip(x - 0.018, x + 0.018, -0.028, 0.028, 0.018, 0.018, 'rearLamp', 0xef101a);
        }
      }
      break;
    }
    case 'microlino':
      new Fascia(mesh, 0.774, -1.189, 0.343, 0.77).blade(
        0.463,
        0,
        0.021,
        0.017,
        'frontLamp',
        0xddeeff,
      );
      new Fascia(mesh, 0.752, 1.235, 0.33, 0.57).blade(
        0.429,
        0,
        0.018,
        0.012,
        'rearLamp',
        0xdf0a18,
      );
      break;
    case 'police-corolla': {
      corollaNose(mesh);
      const nose = new Fascia(mesh, 0.596, -2.272, 0.178, 0.92, 0.076);
      nose.blade(0.492, 0, 0.049, 0.017, 'gloss', RUBBER);
      nose.blade(0.486, 0.023, 0.013, 0.024, 'chrome', BRIGHT);
      nose.medallion(0.078, 0.05);
      new Fascia(mesh, 0.951, 2.257, 0.194, 0.36, 0.065).blade(
        0.57,
        0,
        0.014,
        0.017,
        'chrome',
        BRIGHT,
      );
      break;
    }
    case 'police-duster':
      new Fascia(mesh, 0.959, 2.162, 0.126, 0.075).blade(0.475, 0, 0.046, 0.023, 'trim', RUBBER);
      new Fascia(mesh, 0.34, -2.15, 0.105, -0.36).blade(0.541, 0, 0.079, 0.041, 'chrome', 0x818893);
      break;
  }
}
