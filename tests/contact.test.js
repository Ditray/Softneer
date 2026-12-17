'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const C=require('../src/contact'),D=require('../src/duty');
const plain={entry:0,exit:0,lead:0,end:0,crown:0,tilt:0,helix:0};
test('Uniform spur contact, linear compliance and square root Hertz scaling',()=>{
 const a=C.solve(plain).peak.after,b=C.solve({...plain,torque:480}).peak.after;
 assert.ok(a.error<1e-10);
 assert.ok(Math.abs(a.pressure*2-b.pressure)<1e-8);
 assert.ok(Math.abs(a.pp*4-b.pp)<1e-9);
 assert.ok(a.map.every(row=>row.every(v=>v===row[0])));
 assert.ok(Math.abs(Math.max(...a.wave)-a.force/(32*14))<1e-9);
});
test('Lead compensates misalignment across face; corrections are bounded',()=>{
 const a=C.solve({...plain,tilt:1,lead:-32}).peak.after;
 assert.deepEqual(a.map,C.solve(plain).peak.after.map);
 const o=C.optimize({crown:70,mode:'cycle'},D.sample());
 assert.ok(o.count>10&&o.best<=1.00001);
 assert.ok(o.params.crown<=o.params.limit);
});
test('Reject mixed flanks; peak map tracks torque',()=>{
 const m=D.sample(),r=C.solve({mode:'cycle'},m);
 assert.equal(r.peak.torque,180);assert.equal(r.peak.after.map.length,32);
 m[0].torque*=-1;assert.throws(()=>C.solve({mode:'cycle'},m));
 assert.throws(()=>C.solve({z1:12.4}));
});
