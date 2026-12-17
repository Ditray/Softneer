const test=require('node:test'),a=require('node:assert/strict');
const t=require('../src/thermal'),d=require('../src/duty');
test('Mobilgear viscosity crosses both reference points',()=>{
  for(const [vg,[nu]] of Object.entries(t.oils)){
    a.ok(Math.abs(t.viscosity(vg,40)-vg)<1e-8);
    a.ok(Math.abs(t.viscosity(vg,100)-nu)<1e-8);
    a.ok(t.viscosity(vg,80)>nu);
  }
});
test('heat balance, static clearance and explicit adjustment',()=>{
  const r=t.solve({mesh:0,rolling:0,churn:0,seal:300,ua:10,hours:10000,factor:.5,reliability:'95'});
  a.ok(Math.abs(r.t-55)<1e-5);a.equal(r.adjusted,3200);
  a.ok(Math.abs(r.workingGap-13.75)<1e-9);
  a.ok(t.solve({vg:'320'}).t>t.solve({vg:'68'}).t);
  a.equal(t.solve({}).adjusted,null);
  a.throws(()=>t.solve({ua:.1}));
});
test('two modes use time-weighted heat and separate reference viscosities',()=>{
  const r=t.solve({source:'cycle'},d.sample());
  a.ok(Math.abs(r.heat-r.out)<1e-5);
  a.ok(r.modes[1].need>r.modes[0].need);
  a.equal(t.solve({rpm:0}).kappa,null);
});
