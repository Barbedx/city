// Fast checks without a browser or dependencies: node --test tools/check.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { CHARACTERS, ADULTS, ADULT_ONLY_ITEMS, ADULT_ONLY_CLIPS, glb, info, root } from './lib.mjs';
import {
  createSecondaryMotion,
  motionField,
  motionTargets,
  QUALITY_PROFILES,
  GENERATED_LEVELS,
} from '../babylon/secondary-motion.js';
import { DEFAULTS } from '../babylon/avatar-babylon.js';
import { TEXT, NAMES, detectLang } from '../demo/i18n.js';

const catalog = JSON.parse(readFileSync(root + 'catalog.json', 'utf8'));

test('every model listed in the catalog is a complete GLB', () => {
  for (const c of Object.values(catalog.characters))
    for (const f of [c.model, ...c.variants]) {
      assert.ok(glb(f).animations.length, f);
      assert.ok(statSync(root + f).size < 50e6, `${f} is over GitHub's 50 MB warning size`);
    }
});

test('items and clips in each GLB match its JSON', () => {
  for (const c of CHARACTERS) {
    const g = glb(`models/human_${c}.glb`),
      i = info(c),
      x = g.nodes.map((n) => n.extras).filter(Boolean);
    for (const [slot, items] of Object.entries(i.items))
      for (const id of Object.keys(items))
        assert.ok(
          x.some((e) => e.slot === slot && e.item === id),
          `${c}: ${slot} ${id}`,
        );
    assert.deepEqual(g.animations.map((a) => a.name).sort(), Object.keys(i.clips).sort());
  }
});

test('children have no swimwear, no torso mesh, and no fight or car clips', () => {
  for (const c of CHARACTERS.filter((c) => !ADULTS.includes(c))) {
    const i = info(c),
      ids = Object.values(i.items).flatMap((o) => Object.keys(o));
    for (const id of ADULT_ONLY_ITEMS) assert.ok(!ids.includes(id), `${c} has ${id}`);
    for (const k of ADULT_ONLY_CLIPS) assert.ok(!(k in i.clips), `${c} has clip ${k}`);
    const slots = glb(`models/human_${c}.glb`).nodes.map((n) => n.extras?.slot);
    for (const s of ['chest', 'belly', 'hips']) assert.ok(!slots.includes(s), `${c} has ${s}`);
    assert.ok(i.items.base.top && i.items.base.bottom, `${c} needs a base layer`);
  }
});

test('every vehicle has its files and the clips its riders need', () => {
  const v = JSON.parse(readFileSync(root + 'models/vehicles.json', 'utf8'));
  for (const kind of ['bicycle', 'motorcycle', 'scooter']) {
    const names = glb(`models/${kind}.glb`).nodes.map((n) => n.name);
    for (const n of ['steer', 'wheel_f', 'wheel_r', ...(kind === 'bicycle' ? ['crank', 'pedal_l', 'pedal_r'] : [])])
      assert.ok(names.includes(n), `${kind}: ${n}`);
    assert.ok(v.wheel_radius[kind] && v.wheelbase[kind]);
  }
  for (const c of CHARACTERS) {
    assert.ok(v.fit[c], c);
    for (const k of ['mount', 'dismount', 'ride_wait', 'bike_ride', 'scooter_start', 'scooter_stop', 'scooter_ride'])
      assert.ok(k in info(c).clips, `${c}: ${k}`);
  }
});

test('light models have the clips they are meant for', () => {
  for (const c of CHARACTERS) {
    assert.deepEqual(
      Object.keys(info(`${c}_mid`).clips).sort(),
      Object.keys(info(c).clips).sort(),
      `${c}_mid is stale: run tools/light_models.sh`,
    );
    for (const k of [
      'mount',
      'dismount',
      'ride_wait',
      'bike_ride',
      'scooter_start',
      'scooter_stop',
      'scooter_ride',
      'six_seven',
    ])
      assert.ok(k in info(`${c}_low`).clips, `${c}_low: ${k}`);
    assert.ok('six_seven' in info(`${c}_crowd`).clips);
    for (const v of ['mid', 'low', 'crowd'])
      if (!ADULTS.includes(c))
        for (const k of ADULT_ONLY_CLIPS) assert.ok(!(k in info(`${c}_${v}`).clips), `${c}_${v} has ${k}`);
  }
});

test('default looks use items that exist', () => {
  for (const c of CHARACTERS)
    for (const [slot, ids] of Object.entries(catalog.characters[c].items)) {
      const v = DEFAULTS[c][slot];
      if (v) assert.ok(ids.includes(v.id), `${c}: ${slot} ${v.id}`);
    }
});

test('the interface is complete in both languages', () => {
  assert.deepEqual(Object.keys(TEXT.en).sort(), Object.keys(TEXT.uk).sort());
  assert.deepEqual(Object.keys(NAMES.en).sort(), Object.keys(NAMES.uk).sort());
  const ids = Object.values(catalog.characters).flatMap((c) => [
    ...Object.values(c.items).flat(),
    ...c.face,
    ...c.body,
    ...c.expressions,
  ]);
  for (const id of new Set(ids)) assert.ok(NAMES.en[id], `no label for ${id}`);
  for (const p of catalog.prints) assert.ok(TEXT.en['print.' + p], `no label for print ${p}`);
  for (const p of catalog.patterns) assert.ok(TEXT.en['pattern.' + p], `no label for pattern ${p}`);
  const app = readFileSync(root + 'demo/app.js', 'utf8');
  for (const [, k] of app.matchAll(/\bt\('([\w.]+)'\)/g)) assert.ok(TEXT.en[k], `no text for ${k}`);
});

test('Ukrainian is chosen for people who list Ukrainian or Russian', () => {
  for (const l of [['uk-UA', 'en'], ['ru'], ['en-US', 'ru-RU'], ['de', 'uk']]) assert.equal(detectLang(l), 'uk');
  for (const l of [['en-US'], ['pl', 'de'], []]) assert.equal(detectLang(l), 'en');
});

test('generated files are up to date', () => {
  const files = ['catalog.json', 'schema/look.schema.json', 'babylon/quality.generated.js'],
    before = files.map((f) => readFileSync(root + f, 'utf8'));
  execFileSync(process.execPath, [root + 'tools/catalog.mjs']);
  files.forEach((f, i) =>
    assert.equal(readFileSync(root + f, 'utf8'), before[i], `${f} was stale: commit the new one`),
  );
});

test('links between the documents work', () => {
  for (const f of [
    'README.md',
    'README.uk.md',
    'AGENTS.md',
    'llms.txt',
    'CONTRIBUTING.md',
    'docs/API.md',
    'docs/RECIPES.md',
    'docs/PIPELINE.md',
  ]) {
    const dir = f.includes('/') ? 'docs/' : '';
    for (const [, u] of readFileSync(root + f, 'utf8').matchAll(/\]\((?!https?:|#)([^)#]+)[^)]*\)/g))
      assert.ok(existsSync(root + dir + u), `${f} -> ${u}`);
  }
});

test('quality pins attachments, restrains excursions and settles after a gust', () => {
  const zero = { cloth: [0, 0, 0], hair: [0, 0, 0] };
  const ultra = createSecondaryMotion('ultra');
  const high = createSecondaryMotion('high');
  for (let i = 0; i < 120; i++) {
    ultra.step(1 / 120, zero, [3, 2, 0]);
    high.step(1 / 120, zero, [3, 2, 0]);
  }
  assert.notEqual(ultra.state.hair.pose[0], ultra.state.hair.pose[3]);
  assert.notEqual(ultra.state.cloth.pose[1], 0);
  assert.equal(high.state.cloth.pose[1], 0);
  for (let i = 0; i < 480; i++) ultra.step(1 / 120, zero);
  assert.ok([...ultra.state.cloth.pose, ...ultra.state.hair.pose].every((x) => Math.abs(x) < 0.001));
  ultra.reset();
  assert.ok([...ultra.state.cloth.pose, ...ultra.state.hair.pose].every((x) => x === 0));
  const points = new Float32Array([0, 1.6, 0, 0, 0.82, 0]);
  const cloth = motionField('back', 'cape', 'back_a', points, null, 1.75);
  const hair = motionField('hair', 'ponytail', 'hair', points, [0.1, 1, 0.1, 0], 1.75);
  for (const field of [cloth, hair]) {
    const targets = motionTargets(field, points, QUALITY_PROFILES.ultra);
    assert.equal(targets.length, 6);
    for (const { positions } of targets) {
      assert.deepEqual([...positions.slice(0, 3)], [...points.slice(0, 3)]);
      assert.ok(positions.every((x, i) => Math.abs(x - points[i]) < 0.2));
    }
    assert.ok(targets.some((target) => target.positions[5] > 0.05));
  }
  assert.equal(motionField('hair', 'ponytail', 'hair_tie', points, [0, 1, 1, 0], 1.75), null);
});

test('generated quality levels preserve bounded secondary-motion channels and the clip budgets', () => {
  assert.deepEqual(catalog.quality.avatar, QUALITY_PROFILES);
  assert.deepEqual(catalog.quality.generated, GENERATED_LEVELS);
  for (const c of CHARACTERS) {
    for (const [level, profile] of Object.entries(GENERATED_LEVELS)) {
      const model = `${c}_${level}`;
      const gltf = glb(`models/human_${model}.glb`);
      const metadata = info(model);
      assert.equal(metadata.quality, level);
      assert.ok(metadata.triangles <= profile.triangles * 1.2);
      const targets = gltf.meshes[0].extras?.targetNames ?? [];
      assert.deepEqual(targets, metadata.secondaryMotion);
      assert.equal(targets.length > 0, profile.motionAxes.length > 0);
      const clip = gltf.animations.find((clip) => clip.name === 'walk');
      const channel = clip.channels.find((channel) => channel.target.path === 'weights');
      if (!targets.length) {
        assert.equal(channel, undefined);
        continue;
      }
      for (const axis of profile.motionAxes) {
        assert.ok(targets.includes('cloth_' + axis), model);
        assert.ok(targets.includes('hair_' + axis), model);
      }
      const sampler = clip.samplers[channel.sampler];
      assert.equal(gltf.accessors[sampler.output].count, gltf.accessors[sampler.input].count * targets.length);
      assert.equal(gltf.nodes[channel.target.node].mesh, 0);
      assert.equal(metadata.clips.walk.fps, profile.fps);
    }
  }
});

test('pair scenes keep both roles in phase for every combination of bodies', async () => {
  const { pairs, playPair } = await import('../demo/pairs.js');
  const actors = CHARACTERS.map((id) => ({
    _active: { info: info(id) },
    root: {
      position: {
        set(x) {
          this.x = x;
        },
      },
    },
    setVelocity(v) {
      assert.equal(v, null);
    },
    play(clip, options) {
      assert.ok(options.loop && options.restart);
      this.period = this._active.info.clips[clip].duration / options.speed;
    },
  }));
  for (const id of Object.keys(pairs)) {
    for (const a of actors)
      for (const model of actors) {
        const b = { ...model, root: { position: { ...model.root.position } } };
        playPair(a, b, id);
        assert.ok(Math.abs(a.period - b.period) < 1e-8);
        assert.ok(a.root.position.x < b.root.position.x);
        assert.equal(a.root.position.x + b.root.position.x, 0);
      }
  }
});

test('pair contact shares a meeting point and releases both hands for every height combination', async () => {
  const { contactSeconds, pairContact } = await import('../babylon/pair-contact.js');
  const heights = CHARACTERS.map((name) => info(name).height);
  for (const a of heights)
    for (const b of heights) {
      for (const kind of ['handshake', 'highFive', 'hug']) {
        const place = (t, first) => pairContact(kind, t, first ? a : b, first ? b : a, 0, 0, 0.95, first);
        const one = place(1.5, true),
          two = place(1.5, false);
        assert.equal(place(0, true).target.weight, 0);
        assert.equal(place(contactSeconds, false).target.weight, 0);
        assert.equal(one.target.weight, 1);
        assert.equal(one.target.y, two.target.y);
        if (kind === 'hug') {
          assert.ok(one.secondTarget.left && two.secondTarget.left);
          assert.ok(one.target.y > one.secondTarget.y);
        } else {
          assert.ok(Math.abs(one.target.z + two.target.z + one.forward + two.forward - 0.95) < 1e-6);
          assert.equal(two.target.left, kind === 'highFive');
        }
      }
      for (const x of [-0.65, 0.65]) {
        const hand = pairContact('linked', 1, a, b, x, 0, 0, true).target;
        assert.equal(hand.left, x > 0);
        assert.equal(hand.weight, 1);
      }
    }
});
