'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { assembly } = require('../src/assembly');
const { bearingLife } = require('../src/engine');
const { gearbox, shaft } = require('../src/drivetrain');

const near = (a, b, tol = 1e-9) => assert.ok(
  Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), String(a) + ' ≠ ' + String(b)
);
function input(layout = 'gearbox') {
  return {
    ...Object.fromEntries(assembly.fields.map(f => [f.key, f.value])),
    rows: structuredClone(assembly.templates[layout])
  };
}
function simple(patch = {}) {
  const x = input();
  Object.assign(x, { rpm: 1000, power: 100 * Math.PI / 30, span: 200 });
  x.rows = [{ ...x.rows[0], z1: 25, z2: 50, module: 4, eta: 90, x: 100, ...patch }];
  return x;
}

test('assembly single stage agrees with pitch diameter, force, beam and L10 closed forms', () => {
  const a = simple();
  const r = assembly.calc(a).active;
  const [p] = r.meshes;
  near(p.center, 150);
  near(p.torqueIn, 100);
  near(p.rpmOut, -500);
  near(p.torqueOut, 180);
  near(p.ft, 2000);
  near(p.fr, 2000 * Math.tan(Math.PI / 9));
  near(p.fy, p.fr);
  near(p.fz, p.ft);
  near(r.loss, Math.PI / 3);
  near(r.temperature, 25 + 1000 * Math.PI / 90);
  const F = 2000 / Math.cos(Math.PI / 9);
  for (const [i, s] of r.shafts.entries()) {
    near(s.supports[0].force, F / 2);
    near(s.supports[1].force, F / 2);
    near(s.bending, F * a.span / 4000);
    const EI = 1000 * a.young * Math.PI * s.d ** 4 / 64;
    near(s.deflection, F * a.span ** 3 / (48 * EI));
    near(s.supports[0].life, 1e6 * (s.c * 2000 / F) ** 3 / (60 * Math.abs(s.rpm)));
    near(s.criticalX, 100);
    near(s.sections[i].torsion, s.torque);
    near(s.sections[1 - i].torsion, 0);
    const sigma = 32 * F * a.span / (4 * Math.PI * s.d ** 3);
    const shear = 16000 * s.torque / (Math.PI * s.d ** 3);
    near(s.stress, Math.hypot(sigma, Math.sqrt(3) * shear));
  }
});

test('three-speed gearbox changes only selected pair and preserves hardware', () => {
  const a = input();
  const expected = [[240, 95.06], [432, 96.04], [720, 96.53]];
  for (let mode = 1; mode <= 3; mode++) {
    const { modes, active, comparisons } = assembly.calc({ ...a, mode });
    assert.deepEqual(modes, [1, 2, 3]);
    assert.deepEqual(active.meshes.map(m => m.id), [1, mode + 1]);
    near(active.shafts[2].rpm, expected[mode - 1][0]);
    near(active.efficiency, expected[mode - 1][1]);
    near(active.shafts[2].y, 228);
    near(active.shafts[2].z, 0);
    near(active.balance, 0);
    assert.equal(comparisons.length, 3);
    for (let i = 0; i < 3; i++) near(comparisons[i][3], expected[i][0]);
  }
});

test('series reducer reproduces existing gearbox model, invariant to row permutation', () => {
  const a = input('reducer');
  const expected = gearbox({ ...a, rows: a.rows.map(p => ({ ...p, angle: a.alpha, efficiency: p.eta / 100 })) });
  a.rows.reverse();
  const r = assembly.calc(a).active;
  near(r.useful, expected.power);
  near(r.temperature, expected.temperature);
  near(r.shafts[2].rpm, expected.rpm);
  near(r.shafts[2].torque, expected.torque);
  for (const [i, p] of r.meshes.entries()) near(p.ft, expected.stages[i].ft);
  const middle = r.shafts[1];
  assert.equal(middle.forces.length, 2);
  assert.deepEqual(middle.sections.map(s => s.from), [0, 60, 150]);
  near(middle.sections[0].torsion, 0);
  near(middle.sections[1].torsion, middle.torque);
  near(middle.sections[2].torsion, 0);
});

test('branch weights split only the parent power and maintain the full balance', () => {
  const a = input('split');
  const r = assembly.calc(a).active;
  assert.deepEqual(r.outputs, [3, 4]);
  near(r.shafts[2].power, a.power * 0.98 * 0.6 * 0.98);
  near(r.shafts[3].power, a.power * 0.98 * 0.4 * 0.97);
  near(r.useful + r.loss, a.power);
  const middle = r.shafts[1];
  near(middle.sections[2].torsion, 0.4 * middle.torque);
  near(middle.sections.at(-1).torsion, 0);
  near(r.meshes[1].torqueIn + r.meshes[2].torqueIn, middle.torque);
  a.rows[1].weight *= 7;
  a.rows[2].weight *= 7;
  near(assembly.calc(a).active.efficiency, r.efficiency);
});

test('each shaft balances forces and moments and transfers consistent loads to detailed calculations', () => {
  for (const layout of Object.keys(assembly.templates)) {
    const a = input(layout);
    a.bearingType = 'roller';
    for (const s of assembly.calc(a).active.shafts) {
      for (const key of ['fy', 'fz']) {
        const [left, right] = s.supports;
        near(s.forces.reduce((r, f) => r + f[key], left[key] + right[key]), 0);
        near(s.forces.reduce((r, f) => r + f[key] * f.x, right[key] * a.span), 0);
      }
      const beam = shaft(s.settings);
      near(beam.deflection, s.deflection);
      near(beam.bending, s.bending);
      assert.ok(beam.stress + 1e-9 >= s.stress);
      for (const b of s.supports) {
        const rating = bearingLife({ type: a.bearingType, dynamic: s.c, load: b.force / 1000, rpm: Math.abs(s.rpm), target: a.target });
        near(rating.hours, b.life);
        near(rating.required, b.required);
      }
    }
  }
});

test('reverse rotation changes the tangent only in the rotated mesh plane', () => {
  const a = simple({ angle: 90 });
  for (const sign of [-1, 1]) {
    const r = assembly.calc({ ...a, rpm: sign * a.rpm }).active;
    const p = r.meshes[0];
    near(p.fy, -sign * p.ft);
    near(p.fz, p.fr);
    near(r.shafts[1].y, 0);
    near(r.shafts[1].z, 150);
    near(r.shafts[1].rpm, -sign * 500);
    near(r.shafts[1].supports[0].fy, -p.fy / 2);
  }
});

test('unloaded bearings are represented without nonfinite report values', () => {
  const a = simple({ angle: 0 });
  // Two outgoing forces are equal and opposite at the same axial station.
  a.rows.push({ ...a.rows[0], to: 3, angle: 180 });
  const result = assembly.calc(a);
  assert.ok(result.active.shafts[0].supports.every(b => b.force < 1e-9));
  assert.ok(result.active.shafts[0].supports.every(b => b.life === null));
  assert.ok(result.warnings.some(w => w.includes('габариты венцов')));
  assert.doesNotThrow(() => JSON.stringify(result));
});

test('shaft stress is evaluated at actual torsion intervals, not a combination of unrelated maxima', () => {
  const a = input('split');
  const s = assembly.calc(a).active.shafts[1];
  const beam = shaft(s.settings);
  const sectional = s.sections.flatMap(segment => beam.curve.filter(p => p.x >= segment.from && p.x <= segment.to)
    .map(p => Math.hypot(32000 * p.moment, Math.sqrt(3) * 16000 * segment.torsion) / (Math.PI * s.d ** 3)));
  near(Math.max(...sectional), s.stress);
});

test('selection criteria give a reproducible limiting component and react to changing load', () => {
  const a = input();
  const r = assembly.calc(a).active;
  assert.equal(r.exceeded, 1);
  assert.equal(r.critical.owner, 'Вал 2');
  assert.equal(r.critical.label, 'Опора A');
  const derated = assembly.calc({ ...a, power: a.power / 2 }).active;
  assert.equal(derated.exceeded, 0);
  near(derated.minLife, r.minLife * 8);
  near(derated.critical.fraction, r.critical.fraction / 2);
  near(derated.shafts[2].stress, r.shafts[2].stress / 2);
  const tooth = assembly.calc({ ...a, allowLine: 10 }).active.critical;
  assert.equal(tooth.label, 'Fₜ/b');
});

test('incompatible layouts and inactive modes are diagnosed before drawing', () => {
  for (const [patch, message] of [
    [{ z1: 35 }, /меняет положение/], [{ angle: 1 }, /меняет положение/],
    [{ d: 35 }, /одинаковые/], [{ c: 22 }, /одинаковые/],
    [{ mode: 1 }, /два привода/], [{ from: 6 }, /без связи/],
    [{ from: 3 }, /разные номера/], [{ to: 1 }, /разные номера/],
    [{ eta: 0 }, /КПД/], [{ weight: 0 }, /Вес/], [{ width: 0 }, /венец/],
    [{ x: 219 }, /опорами/], [{ z2: 15.5 }, /целое число/]
  ]) {
    const a = input();
    Object.assign(a.rows[2], patch);
    assert.throws(() => assembly.calc(a), message);
  }
  assert.throws(() => assembly.calc({ ...input(), mode: 6 }), /Выберите режим/);
  assert.throws(() => assembly.calc({ ...input(), rpm: 0 }), /оборотов/);
  assert.throws(() => assembly.calc(simple({ d: 200 })), /диаметра впадин/);
  const loop = input('reducer');
  loop.rows[0].from = 3;
  assert.throws(() => assembly.calc(loop), /замкнутая цепь/);
});

test('adding a stage to each supplied shaft preserves all prior data and physical clearances', () => {
  for (const layout of Object.keys(assembly.templates)) {
    const a = input(layout);
    const original = JSON.stringify(a);
    const model = assembly.calc(a);
    for (const s of model.active.shafts) {
      const patch = assembly.proposePair(a, model, s.id);
      const next = assembly.calc({ ...a, ...patch });
      assert.equal(patch.rows.at(-1).from, s.id);
      assert.equal(next.active.shafts.length, model.active.shafts.length + 1);
      assert.deepEqual(next.modes, model.modes);
      assert.ok(!next.warnings.some(w => /габарит/.test(w)));
      near(next.active.balance, 0);
    }
    assert.equal(JSON.stringify(a), original);
  }
  const a = input();
  a.rows[1].to = 5;
  a.rows[1].angle = 90;
  const patched = assembly.proposePair(a, assembly.calc(a), 5);
  assert.equal(patched.rows.at(-1).mode, 1);
  assert.equal(assembly.calc({ ...a, ...patched, mode: 2 }).active.shafts.length, 3);
});

test('duty cycle weights actual revolutions through hourly damage including repeated modes and reversed motion', () => {
  const a = input();
  a.target = 50000;
  a.cycle = '1 / 20\n2 / 30 / 6,5 / 960\n2 / 50 / 12 / -1800';
  const original = JSON.stringify(a);
  const model = assembly.calc(JSON.parse(original));
  const slices = [
    assembly.calc({ ...a, cycle: '' }).active,
    assembly.calc({ ...a, cycle: '', mode: 2, power: 6.5, rpm: 960 }).active,
    assembly.calc({ ...a, cycle: '', mode: 2, power: 12, rpm: -1800 }).active
  ];
  const weights = [0.2, 0.3, 0.5];
  near(model.cycle.power, 0.2 * a.power + 0.3 * 6.5 + 0.5 * 12);
  near(model.cycle.useful + model.cycle.loss, model.cycle.power);
  near(model.cycle.efficiency, model.cycle.useful / model.cycle.power * 100);
  near(model.active.useful, slices[0].useful);
  for (const b of model.cycle.ratings) {
    const damage = slices.reduce((sum, slice, i) => {
      const shaft = slice.shafts.find(s => s.id === b.shaft);
      const bearing = shaft.supports.find(item => item.side === b.side);
      const revolutions = weights[i] * Math.abs(shaft.rpm) * 60;
      return sum + revolutions / 1e6 * (bearing.force / 1000 / shaft.c) ** 3;
    }, 0);
    near(b.life, 1 / damage);
    near(b.required, b.capacity * Math.cbrt(damage * a.target));
  }
  assert.equal(JSON.stringify(a), original);
  assert.ok(model.cycle.minLife < a.target);
  assert.ok(model.warnings.some(w => w.includes('В цикле')));
  const normal = assembly.calc({ ...a, target: 20000 });
  near(normal.cycle.minLife, model.cycle.minLife);
  assert.ok(!normal.warnings.some(w => w.includes('В цикле недостаточен ресурс')));
});

test('inactive supports incur no damage and roller-bearing cycle validity is checked', () => {
  const a = input();
  a.rows[1].to = 5;
  a.rows[1].angle = 90;
  a.bearingType = 'roller';
  a.cycle = '1 / 25\n3 / 75';
  const r = assembly.calc(a);
  const b = r.cycle.ratings.find(t => t.shaft === 5 && t.side === 'B');
  near(b.life, r.active.shafts.find(s => s.id === 5).supports[1].life * 4);
  near(b.required, b.capacity * (a.target / b.life) ** 0.3);
  assert.throws(() => assembly.calc({ ...a, cycle: '1 / 99' }), /100 %/);
  assert.throws(() => assembly.calc({ ...a, cycle: '1 / 100 / 2' }), /Интервал/);
  assert.throws(() => assembly.calc({ ...a, cycle: '4 / 100' }), /такого режима/);
  assert.throws(() => assembly.calc({ ...a, cycle: '2 / 100 / 3 / 0' }), /оборотов/);
  assert.throws(() => assembly.calc({ ...a, cycle: '1 / 1\n'.repeat(33) }), /32/);
});
