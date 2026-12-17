'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const S=require('../src/system');
const {assembly}=require('../src/assembly');
const fixture=()=>require('../src/project').defaultInput(assembly);
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-8*Math.max(1,Math.abs(y)),x+' != '+y);
test('Loss accounting reproduces cycle exactly without additional losses',()=>{
 const input={...fixture(),cycle:'1/80/10/1400\n2/20/12/500'};
 const a=assembly.calc(input),r=S.solve({},input,{seal:0,rolling:0,churn:0,mesh:90});
 near(r.heat.heat,1000*a.cycle.loss);near(r.power,a.cycle.power);
 near(r.heat.t,input.ambient+r.heat.heat/input.ua);
 assert.equal(r.states.length,2);
 assert.equal(r.states[1].meshes[1].id,3);
 assert.equal(r.supports[0].rows[1].rpm,500);
 assert.ok(r.states.every(v=>v.dynamic.hz.length===2));
});
test('Free single stage against the two-inertia solution and critical speed',()=>{
 const q=fixture();q.rows=q.rows.slice(0,1);
 const r=S.solve({},q),d=r.states[0].dynamic,m=assembly.calc(q).active.meshes[0];
 const omega2=14*m.width*(m.pinion.base**2/d.inertias[0]+m.wheel.base**2/d.inertias[1]);
 near(d.hz[0],Math.sqrt(omega2)/(2*Math.PI));
 q.rpm=d.crossings[0].critical;
 assert.ok(S.solve({},q).states[0].dynamic.crossings[0].risk);
});
test('A seat is independent of shaft body and opposite support',()=>{
 const q=fixture(),r=S.solve({seats:{'2A':35}},q);
 assert.ok(r.supports.find(v=>v.id===2&&v.side==='A').model);
 assert.equal(r.supports.find(v=>v.id===2&&v.side==='B').model,null);
 assert.equal(q.rows[0].d,36);
 assert.throws(()=>S.normalize({seats:{'2A':36}}));
 assert.throws(()=>S.normalize({seats:{'2B<script>':35}}));
});
test('Inventor values use cm, radians, unique names and numeric constants',()=>{
 const r=S.solve({},fixture()),code=S.ilogic(r.parameters);
 assert.match(code,/"SN_Span", 22R/);assert.match(code,/"SN_Alpha", 0.34906585/);
 assert.equal(new Set(r.parameters.map(a=>a.name)).size,r.parameters.length);
 assert.throws(()=>S.ilogic([{name:'";',unit:'mm',value:1}]));
 assert.match(code,/tr.Abort/);
});
test('A thermal error preserves mechanical and dynamic checks',()=>{
 const q=fixture();q.ua=.1;const r=S.solve({},q);
 assert.ok(r.heatIssue);assert.equal(r.heat,undefined);assert.equal(r.states[0].dynamic.hz.length,2);
 assert.throws(()=>S.solve({source:'shared'},q,[{mode:1,percent:100,torque:100,rpm:0,fr:0,fa:0}]));
});
