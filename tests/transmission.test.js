'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const M = require('../src/mechanics');
const S = require('../src/spectrum');
const D = require('../src/drivetrain');
const E = require('../src/engine');

function near(actual, expected, tolerance = 1e-8) {
  assert.ok(Math.abs(actual - expected) < tolerance, `${actual} ≠ ${expected}`);
}

test('planetary power and torque conserve across all six one-fixed-member layouts', () => {
  const members = ['sun', 'ring', 'carrier'];
  for (const driver of members) {
    for (const fixed of members.filter(key => key !== driver)) {
      for (const rpm of [1500, -1500]) {
        const r = M.planetary({ module: 2.5, sun: 40, planet: 20, count: 3, driver, fixed, rpm, torque: 180, sharing: 1.2 });
        assert.equal(r.ring, 80);
        assert.equal(r.phased, true);
        near(r.speed[fixed], 0);
        near(40 * r.speed.sun + 80 * r.speed.ring - 120 * r.speed.carrier, 0);
        near(Object.values(r.moment).reduce((sum, v) => sum + v, 0), 0);
        near(Object.values(r.power).reduce((sum, v) => sum + v, 0), 0);
        assert.ok(r.power[driver] > 0 && r.power[r.output] < 0);
      }
    }
  }
  const input = { module: 2, sun: 40, planet: 20, count: 7, driver: 'sun', fixed: 'ring', rpm: 1500, torque: 100, sharing: 1 };
  assert.equal(M.planetary(input).phased, false);
  assert.throws(() => M.planetary({ ...input, fixed: 'sun' }), /разные/);
});

test('straight bevel at 90 degrees has complementary cones and paired thrust components', () => {
  const r = M.bevel({ module: 3, z1: 24, z2: 48, axes: 90, width: 18, angle: 20, torque: 120, rpm: 1400 });
  near(r.p.angle, Math.atan(.5) * 180 / Math.PI);
  near(r.p.angle + r.g.angle, 90);
  near(r.p.radial, r.g.axial);
  near(r.p.axial, r.g.radial);
  near(r.ft * r.p.meanDiameter / 2000, 120);
  assert.equal(r.rpmOut, 700);
});

test('searched gear pairs hit the working center and meet ratio tolerance', () => {
  const input = { target: 2.5, center: 100, tolerance: .8, helix: 15, angle: 20,
    mMin: 1.5, mMax: 5, zMin: 18, zMax: 120, split: .6, width: 30, torque: 120, rpm: 1450 };
  const r = M.gearSizing(input);
  assert.ok(r.count > 0 && r.candidates.length <= 20);
  for (const item of r.candidates) {
    const gear = D.helicalPair(item.input);
    near(gear.center, input.center);
    assert.ok(Math.abs(item.error) <= input.tolerance);
    assert.ok(gear.contact >= 1);
    assert.deepEqual(gear.warnings, []);
  }
  assert.equal(M.gearSizing({ ...input, center: 2 }).count, 0);
});

test('profile shift changes exported transverse tooth thickness at the pitch radius', () => {
  const gear = D.helicalPair({ module: 3, z1: 30, z2: 60, angle: 20, helix: 15, x1: .34, x2: .1, width: 30, torque: 100, rpm: 1450 });
  const { pinion } = gear;
  const points = E.gearOutline(pinion, gear.alpha);
  const firstRightFlank = points.find(([x, y]) => x > 0 && y > 0);
  assert.ok(firstRightFlank && points.length > 1000);
  const zeroShift = (Math.PI / 2) / pinion.z;
  near(pinion.halfThickness - zeroShift, 2 * .34 * Math.tan(Math.PI / 9) / pinion.z);
  assert.match(E.gearDxf(points, 'transverse profile'), /LWPOLYLINE/);
});

const boltInput = {
  source: 'preload', diameter: 12, pitch: 1.75, preload: 30, tightening: 80, nutFactor: .2,
  scatter: 0, settlement: 0, kb: 200, kc: 600, minForce: 0, maxForce: 20, proof: 600, alternating: 65
};

test('preloaded bolt follows force equilibrium and changes stiffness at separation', () => {
  const r = M.bolt(boltInput);
  near(r.phi, .25);
  near(r.separation, 40);
  near(r.clamp, 15);
  near(r.stress, 35000 / r.area);
  near(r.amplitude, 2500 / r.area);
  const open = M.bolt({ ...boltInput, maxForce: 45 });
  near(open.clamp, 0);
  near(open.stress, 45000 / r.area);
  assert.ok(open.warnings.some(message => message.includes('раскрывается')));
  const byTorque = M.bolt({ ...boltInput, source: 'torque', tightening: 72, scatter: 20 });
  near(byTorque.nominal, 30);
  near(byTorque.low, 24);
});

test('roller equilibrium recovers the radial force and reproduces the line contact pressure relation', () => {
  for (const phase of ['on', 'between']) {
    const r = M.rollerContact({ load: 18, count: 14, clearance: 20, phase, stiffness: 190,
      diameter: 10, length: 13, inner: 32, outer: 42, young: 210, poisson: .3 });
    near(r.rows.reduce((sum, v) => sum + v.q * Math.cos(v.angle * Math.PI / 180), 0), 18000, 1e-6);
    near(r.rows.reduce((sum, v) => sum + v.q * Math.sin(v.angle * Math.PI / 180), 0), 0, 1e-6);
    near(r.max.inner.pressure * Math.PI * r.max.inner.width * 13 / 2, r.max.q);
    assert.ok(r.max.inner.pressure > r.max.outer.pressure);
  }
});

test('constant two tooth pairs have zero mesh variation and integer sinusoid gives its exact harmonic', () => {
  const input = { ratio: 2, force: 1600, stiffness: 200, radius: 60, waviness: 0, waves: 3, phase: 0 };
  const r = M.meshError(input);
  near(r.mean, 4);
  near(r.swing, 0);
  const sinusoid = M.meshError({ ...input, waviness: 2 });
  near(sinusoid.swing, 4);
  near(sinusoid.rms, Math.SQRT2);
  near(sinusoid.harmonics[2].amplitude, 2);
  near(sinusoid.harmonics[0].amplitude, 0);
});

test('roller edge relief redistributes pressure toward the center and preserves radial balance', () => {
  const input = { load: 18, count: 14, clearance: 20, phase: 'on', stiffness: 190,
    diameter: 10, length: 13, inner: 32, outer: 42, young: 210, poisson: .3 };
  const flat = M.rollerContact(input);
  const relieved = M.rollerContact({ ...input, crown: 50 });
  near(relieved.residual, 0, 1e-6);
  near(relieved.pressureProfile.reduce((sum, slice) => sum + slice.q, 0), relieved.max.q, 1e-6);
  assert.ok(relieved.displacement > flat.displacement);
  assert.ok(relieved.pressureProfile[20].inner > relieved.pressureProfile[0].inner);
  near(relieved.pressureProfile[0].inner, relieved.pressureProfile.at(-1).inner);
});

test('rainflow handles plateaus, interior loops, and residual half cycles', () => {
  assert.deepEqual(S.rainflow([1, 1, 1]), []);
  const cycles = S.rainflow([-2, 1, 1, -3, 5, -1, 3, -4, 4, -2]);
  assert.deepEqual(cycles.map(c => [c.range, c.count]), [[3,.5],[4,.5],[4,1],[8,.5],[9,.5],[8,.5],[6,.5]]);
  assert.equal(S.rainflow([-5, 5, -5]).reduce((count, c) => count + c.count, 0), 1);
  assert.equal(S.rainflow([-5, 5, -5]).every(c => c.reversed), true);
});

const spectrumInput = {
  bins: 8, type: 'ball', dynamic: 50, baseLoad: 1, loadFactor: .01, reference: 5, life: 1e6, slope: 4
};

test('spectrum weights rolling load with actual revolutions and computes fatigue from amplitude', () => {
  const r = S.loadSpectrum({ ...spectrumInput, series: 'time_s;torque_nm;rpm;load_kn\n0;-5;600;2,0\n10;5;1200;4,0\n20;-5;900;5,0' });
  near(r.revolutions, 300);
  near(r.equivalent ** 3, (100 * 2 ** 3 + 200 * 4 ** 3) / 300);
  near(r.lifeHours, (50 / r.equivalent) ** 3 * 1e6 / (300 * 3600 / 20));
  near(r.damage, 1e-6);
  near(r.total, 1);
  near(r.duty.reduce((sum, bin) => sum + bin.forwards + bin.backwards, 0), 20);
});

test('CSV supports UTF-8 BOM and refuses duplicate time and blank cells', () => {
  const parsed = S.parseSeries('\uFEFFtime_s,torque_nm,rpm\r\n0,20,-600\r\n2,25,600');
  assert.equal(parsed[0].rpm, -600);
  assert.equal(parsed[0].load, undefined);
  assert.throws(() => S.parseSeries('0;20;600\n0;20;600'), /возрастать/);
  assert.throws(() => S.parseSeries('0;;600\n1;20;600'), /неверное/);
  const stationary = S.loadSpectrum({ ...spectrumInput, series: '0,0,0\n2,0,0' });
  assert.equal(stationary.lifeHours, null);
  assert.equal(stationary.damage, 0);
});
