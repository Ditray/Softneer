'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { joint } = require('../src/joint');

const input = {
  ...Object.fromEntries(joint.fields.map(f=>[f.key,f.value])),
  rows: joint.rows.defaults
};
const centered = {...input, ex:0, ey:0, Mx:0, My:0};
function near(a,b,tol=1e-8) {
  assert.ok(Number.isFinite(a) && Math.abs(a-b)<=tol*Math.max(1,Math.abs(b)), a+' != '+b);
}

// Full contact: bolt extension and layer decompression are equal.
// On separation only the bolt group carries the external load.
test('joint: centred tensile load agrees with the closed-form spring split and lift-off limit',()=>{
  const p=centered, n=p.rows.length;
  const {f,area}=p.rows[0];
  const face=p.w*p.h-Math.PI*(p.bore**2+n*p.hole**2)/4;
  const kc=p.k*face/1000, kb=p.E*area/p.length;
  const split=n*kb/(n*kb+kc);
  const Fsep=n*f/(1-split);
  const r=joint.calc(p);
  near(r.contact,100);
  near(r.contactArea,face);
  near(r.gap,0);
  near(r.event.factor,Fsep/p.F);
  near(r.contactForce,n*f-p.F*(1-split));
  for (const bolt of r.fasteners) near(bolt.force,f+p.F*split/n);
  const threshold=joint.calc({...p,F:Fsep});
  assert.equal(threshold.gap,0);
  assert.equal(threshold.pMax,0);
  near(threshold.contactForce,0);
  const opened=joint.calc({...p,F:Fsep+80});
  near(opened.gap,80/(n*kb));
  near(opened.contact,0);
  near(opened.contactForce,0);
  for (const bolt of opened.fasteners) near(bolt.force,(Fsep+80)/n);
});

test('joint: high compression unloads all bolts without producing compressive bolt forces',()=>{
  const r=joint.calc({...centered,F:-12000});
  near(r.contact,100);
  near(r.contactForce,12000);
  for (const pt of r.fasteners) near(pt.force,0);
  assert.match(r.event.type,/Разгрузка/);
  assert.ok(r.event.factor>0 && r.event.factor<1);
});

for (const shape of ['plate','round']) {
  test('joint: exact half-face equilibrium with central bore and holes cut by opening line, '+shape,()=>{
    const p={...centered,shape};
    const a=p.w/2, b=p.h/2, r=p.hole/2, c=p.bore/2;
    const A=(shape==='round'?Math.PI*a*a:4*a*b)-Math.PI*(c*c+p.rows.length*r*r);
    // Construct an exact target u=s*x. Integrate the known pressure ramp
    // independently on x<0 by static moments of a half-disk / rectangle.
    const S=(shape==='round'?2*a**3/3:a*a*b)-2*c**3/3-2*85*Math.PI*r*r-4*r**3/3;
    const I=(shape==='round'?Math.PI*a**4/8:2*a**3*b/3)-Math.PI*c**4/8
      -2*Math.PI*r*r*(85**2+r*r/4)-Math.PI*r**4/4;
    const slope=4e-5, k=p.k/1000, P=k*slope*S;
    const preU=-p.rows.reduce((f,row)=>f+row.f,0)/(k*A);
    const forces=p.rows.map(pt=>pt.f+(slope*pt.x-preU)*pt.area*p.E/p.length);
    const F=forces.reduce((v,f)=>v+f,0)-P;
    const My=-forces.reduce((v,f,i)=>v+f*p.rows[i].x,0)-k*slope*I;
    const solved=joint.calc({...p,F,My});
    near(solved.contact,50);
    near(solved.contactArea,A/2);
    near(solved.contactForce,P);
    near(solved.gap,slope*a,1e-10);
    near(solved.pMax,slope*a*p.k);
    solved.fasteners.forEach((bolt,i)=>near(bolt.force,forces[i]));
  });
}

test('joint: first event is independent of slider, sign conventions include eccentric load',()=>{
  const r=joint.calc(input);
  const lambda=r.event.factor;
  assert.ok(lambda>0 && lambda<1);
  assert.match(r.event.type,/Раскрытие/);
  const before=joint.calc({...input,load:lambda*99});
  const after=joint.calc({...input,load:lambda*101});
  near(before.gap,0);
  assert.ok(after.gap>0);
  near(before.event.factor,after.event.factor);
  const equivalent=joint.calc({...centered,Mx:input.Mx+input.F*input.ey, My:input.My-input.F*input.ex});
  near(r.gap,equivalent.gap);
  near(r.contact,equivalent.contact);
  r.fasteners.forEach((pt,i)=>near(pt.force,equivalent.fasteners[i].force));
});

test('joint: arbitrary preload, nonuniform cross-sections, rotation invariance and force closure',()=>{
  const p={...input,load:136,rows:input.rows.map((v,i)=>({...v,area:v.area+3*i,x:v.x+0.7*i,f:v.f+1.5*i}))};
  const r=joint.calc(p);
  const rotated=joint.calc({...p,w:p.h,h:p.w,ex:-p.ey,ey:p.ex,Mx:-p.My,My:p.Mx,
    rows:p.rows.map(v=>({...v,x:-v.y,y:v.x})).reverse()});
  near(r.contact,rotated.contact);
  near(r.gap,rotated.gap);
  near(r.pMax,rotated.pMax);
  near(r.event.factor,rotated.event.factor);
  near(r.fasteners.reduce((a,pt)=>a+pt.force,0)-r.contactForce,p.F*p.load/100);
  r.fasteners.forEach((pt,i)=>near(pt.force,rotated.fasteners[p.rows.length-i-1].force));
  for (const balance of r.details[2].rows) near(balance[1]+balance[2]+balance[3],0,1e-5);
});

test('joint: biased preload may already open the joint before external loading',()=>{
  const r=joint.calc({...input,load:0,rows:input.rows.map(v=>({...v,f:v.x>0?60:3}))});
  assert.ok(r.gap>0 && r.contact<100 && r.contact>0);
  near(r.event.factor,0);
  near(r.contactForce,132);
  r.fasteners.forEach(v=>near(v.force,v.preload));
  assert.ok(r.warnings.some(s=>s.includes('при затяжке')));
});

test('joint: circle and frame layouts retain adjusted preload and reject interference',()=>{
  for (const circular of [true,false]) {
    const p={...input,rows:input.rows.map((v,i)=>({...v,f:21+i}))};
    for (const count of [3,4,6,9,16,24,32]) {
      const arranged=joint.layout(p,count,circular);
      assert.equal(arranged.length,count);
      near(arranged[2].f,23);
      if (count>6) near(arranged[6].f,21);
      const r=joint.calc({...p,rows:arranged});
      assert.ok(Math.max(...r.residual.map(Math.abs))<1e-6);
    }
  }
  assert.throws(()=>joint.layout(input,33,true),RangeError);
  assert.throws(()=>joint.layout({...input,bore:144},6,true),RangeError);
});

test('joint: validation prevents ill-posed or physically invalid configurations',()=>{
  const cases=[
    {rows:input.rows.slice(0,2)}, {rows:input.rows.slice(0,3)}, {bore:160}, {hole:2}, {k:0},
    {E:0}, {limit:-100}, {load:201}, {load:-1}, {F:NaN}, {length:Infinity},
    ...[{x:110},{x:0,y:0},{x:2,y:55},{f:0},{area:0},{x:NaN}].map(edit=>({
      rows:input.rows.map((v,i)=>i===0?{...v,...edit}:v)
    }))
  ];
  for (const changes of cases) assert.throws(()=>joint.calc({...input,...changes}),RangeError);
});
