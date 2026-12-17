'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const g=require('../src/gear-design');
const narrow={mode:'fine',moduleMin:2.5,moduleMax:2.5,zMin:26,zMax:26,widthMin:40,widthMax:40,
  helixMin:25,helixMax:25,x1Min:0,x1Max:0,x2Min:-.25,x2Max:-.25};
test('Fixed centre recovers the same profile shifts after refinement',()=>{
  const r=g.search(narrow), q=r.candidates[0];
  assert.equal(q.u,3);
  const a=g.search({...narrow,centerMin:q.a,centerMax:q.a}).candidates[0];
  assert.ok(Math.abs(a.input.x2+.25)<1e-8);
  assert.ok(g.search(g.refine(r.p,q.input)).candidates.some(v=>Math.abs(v.a-q.a)<1e-7));
  assert.equal(g.search({...narrow,sh:5}).rejected.strength,1);
});
test('Stationary peak, reversing duty and equivalent cycles',()=>{
  const r=g.search({...narrow,useCycle:true},[{percent:25,rpm:0,torque:100},{percent:75,rpm:-1000,torque:-50}]);
  assert.equal(r.load.peak,100);assert.equal(r.load.nh,45000/64);
  assert.equal(r.load.nf,r.load.nh);assert.equal(r.load.negative,true);
  assert.throws(()=>g.search({useCycle:true},[]));
  assert.throws(()=>g.search({...narrow,widthMin:1,widthStep:.01}));
});
test('Non-dominated lightweight variants including tied solutions',()=>{
  const rows=[[1,3],[2,4],[1,3],[2,3],[3,2],[4,5]].map(([mass,margin])=>({mass,margin}));
  assert.deepEqual(g.pareto(rows),[rows[0],rows[1],rows[2],rows[5]]);
});
