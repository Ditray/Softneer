'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {circuit}=require('../src/circuit');
const example=()=>({...Object.fromEntries(circuit.fields.map(f=>[f.key,f.value])),rows:structuredClone(circuit.rows.defaults)});
test('hydraulic motor and gear reduction conserve energy including all four losses',()=>{
  const p=example(), r=circuit.calc(p);
  assert.ok(Math.abs(r.motor.q-30.682)<1e-10);
  assert.ok(Math.abs(r.outputSpeed-174.503875)<1e-8);
  assert.ok(Math.abs(r.motor.power-r.heat-r.useful)<1e-12);
  assert.equal(r.losses.length,4);
  assert.ok(r.losses.every(([,value])=>value>0));
  assert.ok(Math.abs(r.useful-p.loadTorque*r.outputSpeed*Math.PI/30000)<1e-12);
});
test('pipe resistance increases pump torque at unchanged theoretical flow',()=>{
  const p=example(), a=circuit.calc(p);
  p.rows[0].diameter/=2;
  const b=circuit.calc(p);
  assert.equal(b.outputSpeed,a.outputSpeed);
  assert.ok(b.motor.torque>a.motor.torque);
  assert.ok(b.torqueLimit<a.torqueLimit);
  assert.ok(b.heat>a.heat);
});
test('hydraulic pressure limit is the boundary of feasible load',()=>{
  const p=example(), r=circuit.calc(p);
  const a=circuit.calc({...p,loadTorque:r.torqueLimit});
  assert.ok(Math.abs(a.pressureReserve)<1e-10);
  const b=circuit.calc({...p,loadTorque:r.torqueLimit*1.1});
  assert.ok(b.pressureReserve<0 && b.warnings[0].includes('недостижим'));
  assert.throws(()=>circuit.calc({...p,eta:1.05}),/КПД/);
});

test('perfect machines do not report negative loss shares at vanishing line resistance',()=>{
  const r=circuit.calc({...example(),pumpVol:1,pumpMech:1,motorVol:1,motorMech:1,eta:1,loadTorque:2,
    rows:[{group:1,length:0.001,diameter:5000,roughness:0,local:0}]});
  assert.equal(r.losses[1][1],r.heat);
  for(const [,value] of r.losses) assert.ok(value>=0);
});
