'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const project=require('../src/project');
const {supported,build,rotationClock}=require('../src/geometry');
const {render}=require('../src/viewport');
function load(){
  const env=vm.createContext({structuredClone,TextDecoder,TextEncoder});
  const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
  for(const [,file]of read('index.html').matchAll(/<script defer src="(src\/[^"]+)"/g)){
    if(file!=='src/app.js')vm.runInContext(read(file),env,{filename:file});
    assert.ok(read('desktop/main.cjs').includes("'"+path.basename(file,'.js')+"'"),file);
  }
  return env;
}
const env=load(),tools=env.SoftneerTools,ref=env.SoftneerReference;
const input=id=>project.parseDraft(tools[id],project.defaultInput(tools[id]),id);
function model(id,params=input(id)){
  return build(id,params,tools[id].calc(params));
}
test('every field and table column has a named description and diagram in the packaged modules',()=>{
  const keys=[];
  for(const [id,t]of Object.entries(tools)){
    assert.ok(t.note&&t.method&&t.subtitle&&ref.interpretation[id].length>40,id);
    for(const f of ref.fields(t)){
      const key=id+'.'+(f.row?'row.':'')+f.key;
      keys.push(key);
      assert.ok(f.label,key);
      assert.ok(ref.lookup(id,f.key,f.row).length>=14,key);
      const svg=ref.diagram(id,f.key,'<test>');
      assert.match(svg,/^<svg.*<(?:path|circle) .*<\/svg>$/);
      assert.doesNotMatch(svg,/<test>|undefined|NaN|Infinity/);
    }
  }
  assert.deepEqual(keys.sort(),Object.keys(env.SoftneerGlossary).sort());
  assert.equal(keys.length,632);
  assert.notEqual(ref.lookup('assembly','mode'),ref.lookup('assembly','mode',true));
});
for(const id of supported)test('mesh integrity and animated raster · '+id,()=>{
  const m=model(id),w=320,h=226;
  const frame={w,h,color:new Uint32Array(w*h),depth:new Float32Array(w*h)};
  for(const p of m.parts){
    assert.ok(p.xyz.every(Number.isFinite));
    assert.ok(p.faces.every(v=>v*3<p.xyz.length));
  }
  render(frame,m,{...m,zoom:1});
  const first=frame.color.slice();
  assert.ok(first.filter(x=>x).length>300,id);
  m.update(m.start+.78);
  render(frame,m,{...m,zoom:1});
  assert.ok(first.some((c,i)=>c!==frame.color[i]));
  assert.ok(frame.depth.every(v=>v===-Infinity||Number.isFinite(v)));
});
test('opposite rotation conserves tooth phase in all three modes, even for signed speed',()=>{
  for(const mode of [1,2,3]){
    const p={...input('assembly'),mode,rpm:-720},r=tools.assembly.calc(p),s=build('assembly',p,r);
    assert.ok(s.speed<0);
    for(const pair of r.active.meshes){
      const wheels=s.parts.filter(b=>b.xyz.length>1500&&b.z===pair.x-p.span/2);
      assert.equal(wheels.length,2);
      s.update(1.47);
      const [a,b]=wheels;
      assert.ok(Math.abs((a.rotation-a.angle)*pair.z1+(b.rotation-b.angle)*pair.z2)<1e-8);
      assert.ok(Math.abs(Math.hypot(a.x-b.x,a.y-b.y)-pair.center)<1e-9);
    }
  }
});
test('helical tooth net twist follows face width and has opposite handedness',()=>{
  const p=input('helical'),r=tools.helical.calc(p),s=build('helical',p,r);
  const wheels=s.parts.filter(part=>part.xyz.length>1500);
  assert.equal(wheels.length,2);
  wheels.forEach((g,i)=>{
    const a=g.xyz,j=a.findIndex((v,k)=>k%3===2&&Math.abs(v-p.width/2)<1e-7);
    const twist=Math.atan2(a[j-1],a[j-2])-Math.atan2(a[1],a[0]);
    const pitch=(i?r.wheel:r.pinion).radius;
    assert.ok(Math.abs(twist*pitch-(i?-1:1)*p.width*Math.tan(p.helix*Math.PI/180))<1e-5);
  });
});
test('slider follows closed chain at dead centres and through one revolution',()=>{
  const p=input('motion'),scene=model('motion');
  for(let i=0;i<360;i+=3){
    scene.update(i*Math.PI/180);
    const pin=scene.parts[6],block=scene.parts[7];
    assert.ok(Math.abs(Math.hypot(pin.x-block.x,pin.y)-p.rod)<1e-9);
    assert.ok(Math.abs(block.x-tools.motion.calc({...p,theta:i}).x)<1e-8);
  }
});
test('bearing shortfall is explicit, roundoff at exact target is not a warning',()=>{
  const p=input('bearing'),r=tools.bearing.calc(p);
  assert.ok(r.hours<p.target&&r.warnings.some(w=>w.includes('ниже заданного')));
  const exact=tools.bearing.calc({...p,dynamic:r.required});
  assert.ok(!exact.warnings.some(w=>w.includes('ниже заданного')));
});

test('straight bevel gears share a pitch generator and preserve tooth phase',()=>{
  for(const axes of [60,90,110]){
    const p={...input('bevel'),axes};
    const r=tools.bevel.calc(p),s=model('bevel',p);
    const [a,b]=s.parts;
    const d=r.p.angle*Math.PI/180;
    assert.ok(Math.abs(b.axis-d-r.g.angle*Math.PI/180)<1e-10);
    for(const gear of [a,b]){
      const {xyz}=gear;
      const k=1-p.width/r.outer;
      for(let j=0;j<3;j++)assert.ok(Math.abs(xyz[xyz.length/2+j]-k*xyz[j])<1e-4);
    }
    for(const phase of [0,.5,2*Math.PI]){
      s.update(phase);
      assert.ok(Math.abs(a.rotation*p.z1+(b.rotation-Math.PI)*p.z2-Math.PI)<1e-9);
    }
  }
  assert.equal(model('bevel',{...input('bevel'),rpm:0}).speed,0);
});

test('gear playback preserves driven wheel orientation when seeking after a full input turn',()=>{
  const tau=Math.PI*2;
  for(const id of ['gear','helical','bevel']){
    const m=model(id,{...input(id),z1:24,z2:56});
    assert.equal(m.clock.turns,7n);
    m.clock.advance(tau+.12);
    m.clock.seek(90);
    assert.ok(Math.abs(m.clock.angle-1.25*tau)<1e-10);
    m.update(m.clock.angle);
    const driven=m.parts.find(s=>s.ratio<0);
    assert.ok(Math.abs(driven.rotation-driven.angle+1.25*tau*3/7)<1e-10);
    m.clock.reset();
    assert.equal(m.clock.angle,0);
  }
});

test('compound and branched gear cycles close only when every shaft returns',()=>{
  const tau=Math.PI*2;
  const branch=rotationClock([{from:1,to:2,z1:20,z2:40},{from:2,to:3,z1:20,z2:50},{from:2,to:4,z1:24,z2:36}]);
  // Shaft speeds are -1/2, 1/5 and 1/3 relative to the input.
  assert.equal(branch.turns,30n);
  for(const [mode,count] of [[1,6],[2,10],[3,2]]){
    const s=model('assembly',{...input('assembly'),mode,rpm:-720});
    assert.equal(s.clock.turns,BigInt(count));
    s.clock.advance(tau*count-.003);
    s.update(-s.clock.angle);
    const end=s.parts.map(a=>a.rotation);
    s.clock.advance(.007);
    s.update(-s.clock.angle);
    assert.ok(Math.abs(s.clock.angle-.004)<1e-11);
    s.parts.forEach((part,i)=>{
      const error=part.rotation-end[i]+.007*part.ratio;
      assert.ok(Math.abs(error/tau-Math.round(error/tau))<1e-9);
    });
  }
});
