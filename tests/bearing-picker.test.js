'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const bp=require('../src/bearing-picker');
const engine=require('../src/engine');
const bearing=bp.catalog.find(b=>b.id==='6207');
const candidate=(fields,cycle)=>bp.calculate({...bp.defaults,...fields},cycle).find(b=>b.id==='6207');
const close=(v,t)=>assert.ok(Math.abs(v-t)<1e-8*Math.max(1,Math.abs(t)),v+' ≠ '+t);
test('NTN 6207 reference and dimension, speed and life filtering',()=>{
  assert.equal(new Set(bp.catalog.map(b=>b.id)).size,bp.catalog.length);
  for(const b of bp.catalog)assert.ok(b.d<b.D&&b.B>0&&b.C>b.C0&&b.C0>b.Cu&&b.f0>0&&b.oil>=b.grease);
  assert.deepEqual(bp.calculate(bp.defaults).filter(b=>b.ok).map(b=>b.id),['6207','6307']);
  close(candidate({}).hours,31814.31111111111);
  const x={maxD:71,maxB:16,rpm:10000};
  assert.deepEqual(candidate(x).reasons,['Диаметр D','Ширина B','Обороты','Ресурс']);
  assert.ok(!candidate({...x,lubricant:'oil'}).reasons.includes('Обороты'));
});
test('Combined load factors interpolate NTN f0Fa/C0, detect outside table',()=>{
  const fa=bearing.C0*1.03/bearing.f0;
  const eq=bp.equivalent(bearing,2,fa);
  close(eq.e,.28);close(eq.Y,1.55);close(eq.P,.56*2+1.55*fa);
  assert.equal(candidate({fa:15}).hours,null);
});
test('Weight by revolutions, retain stopped static peak and reverse rotations',()=>{
  const r=candidate({cycle:true},[{percent:40,rpm:1500,fr:2,fa:0},{percent:20,rpm:-750,fr:5,fa:0},{percent:40,rpm:0,fr:20,fa:0}]);
  close(r.load,Math.cbrt((4*8+125)/5));close(r.rpm,750);close(r.staticRatio,15.3/20);
  assert.ok(r.reasons.includes('Статика'));
  close(r.hours,engine.bearingLife({type:'ball',load:r.load,dynamic:r.C,rpm:r.rpm,target:20000}).hours);
  assert.equal(candidate({rpm:0}).hours,null);
});
test('Changing the shaft clears the old selection and imported loads are validated',()=>{
  const p=bp.fromShaft({...bp.defaults,selected:'6207',cycle:true},{diameter:45,rpm:-900,fr:1.6});
  assert.equal(p.selected,'');assert.equal(p.cycle,false);assert.equal(p.fa,0);assert.equal(p.rpm,900);
  assert.throws(()=>bp.normalize({...p,selected:'6207'}));
  assert.throws(()=>bp.normalize({diameter:Infinity}));
  assert.throws(()=>bp.calculate({cycle:true},[{percent:50,rpm:300,fr:1,fa:0}]));
});
