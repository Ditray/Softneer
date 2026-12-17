'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const duty=require('../src/duty');
const {parseSeries}=require('../src/spectrum');
test('common cycle preserves chronological intervals, rpm and load direction',()=>{
  const rows=duty.sample();
  Object.assign(rows[1],{rpm:-750,torque:-180,fa:-1});
  assert.deepEqual(duty.parse(duty.csv(rows)),rows);
  const pts=parseSeries(duty.series(rows));
  assert.deepEqual(pts.map(p=>p.t),[0,2880,3600]);
  assert.equal(pts[1].torque,-180);
  const cycle=duty.patch('assembly',rows).cycle.split('\n')[1].split(' / ').map(Number);
  assert.ok(Math.abs(cycle[2]-4.5*Math.PI)<1e-8);
  assert.equal(cycle[3],-750);
  assert.equal(duty.patch('involuteSpline',rows).T,180);
});
test('stops remain available for statics but cannot become fictitious power',()=>{
  const rows=duty.sample();rows[0].rpm=0;
  assert.equal(duty.normalize(rows)[0].fr,2);
  assert.throws(()=>duty.patch('assembly',rows));
  rows[0].percent=79;
  assert.throws(()=>duty.normalize(rows));
  assert.throws(()=>duty.parse(duty.csv(duty.sample()).replace('1500','')));
});
