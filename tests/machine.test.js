'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const models={...require('../src/machine'),...require('../src/special')};
const guide=require('../src/guide');
const D=require('../src/drivetrain');
const E=require('../src/engine');
const defaults=t=>({...Object.fromEntries(t.fields.map(f=>[f.key,f.value])),rows:t.rows?.defaults});
const calc=(key,input={})=>models[key].calc({...defaults(models[key]),...input});
const near=(a,b,t=1e-8)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=t*Math.max(1,Math.abs(b)),a+' ≠ '+b);
const values=r=>r.metrics.map(m=>m.value);
test('all additional tools produce reports, metrics and plots and reject invalid fields',()=>{
 assert.equal(Object.keys(models).length,38);
 for(const [id,t] of Object.entries(models)){
  const r=calc(id);
  assert.equal(r.metrics.length,4,id);
  assert.ok(values(r).every(Number.isFinite)&&r.details.length&&(r.plot.series||r.plot.bars),id);
  for(const f of t.fields)assert.throws(()=>calc(id,{[f.key]:NaN}),RangeError,id+' '+f.key);
  if(t.rows)assert.throws(()=>calc(id,{rows:[]}),RangeError);
 }
});
test('47 example families and 12 editable cases have unique identifiers',()=>{
 assert.equal(new Set(guide.list.map(c=>c.code)).size,47);
 assert.equal(new Set(guide.cases.map(c=>c.key)).size,12);
});
for(const c of guide.cases){
 test(c.code+' · '+c.title,()=>{
  const r=c.id==='helical'?D.helicalPair(c.input):calc(c.id,c.input);
  for(const [,expected,get] of c.checks)near(get(r),expected,1e-7);
 });
}
test('fit pressure matches solid shaft solution and zero effective interference cannot hold torque',()=>{
 const r=calc('press',{d:40,di:0,D:80,lo:40,hi:40,loss:0});
 near(values(r)[0],210000*.001*(1-.25)/2);
 near(values(calc('press',{lo:-10}))[0],0);
 assert.throws(()=>calc('press',{di:45}));
});
test('key torque, pin, shaft ring, woodruff and Hirth checks preserve load scaling',()=>{
 near(values(calc('key'))[0],2000*1.25*120/(40*3*32));
 near(values(calc('pin'))[1],20000/(Math.PI*16**2));
 near(values(calc('retainer',{ring:100}))[2],100);
 near(values(calc('hirth'))[1],3000/Math.sqrt(3));
 near(values(calc('woodruff',{T:240}))[1],2*values(calc('woodruff'))[1]);
});
test('conical joint loses axial hold at low friction, extra clamp increases capacity',()=>{
 const loss=calc('cone',{mu:.01});
 near(values(loss)[2],0);
 assert.ok(values(calc('cone',{mu:.01,hold:loss.details[0].rows[0][1]*Math.sin(values(loss)[0]*Math.PI/180)}))[2]>0);
 near(values(calc('split',{bolts:8}))[1],2*values(calc('split'))[1]);
});
test('Hertz pressure integrates to applied load, for circular and line contact',()=>{
 for(const mode of ['ball','line']){
  const [p,,mean,A]=values(calc('hertz',{mode}));
  near(A*mean,100);near(p/mean,mode==='ball'?1.5:4/Math.PI);
 }
 assert.throws(()=>calc('hertz',{R:-12.5}));
});
test('torsion bar obeys fourth power law, helical leg spring rate scales with wire diameter',()=>{
 near(values(calc('torsionbar',{d:40}))[0]*16,values(calc('torsionbar'))[0]);
 near(values(calc('leg',{d:6}))[0],16*values(calc('leg'))[0]);
 assert.throws(()=>calc('compression',{F2:50000}));
});
test('disc pack doubles force in parallel and doubles stroke in series',()=>{
 const a=values(calc('disc'))[0];near(values(calc('disc',{p:2}))[0],2*a);
 near(values(calc('disc',{n:4,s:2}))[0],a);
});
test('rack power, zero-friction worm and screw conserve input power',()=>{
 const [v,f]=values(calc('rack'));
 near(v*f,120*1450*Math.PI/30);near(values(calc('worm',{mu:0}))[0],100);
 near(values(calc('screw',{mu:0,u:0}))[2],100);
});
test('equal wheels give two straight spans and one circumference',()=>{
 for(const id of ['chain','timing']){
  const [N,a]=values(calc(id,{z:20,Z:20,p:10,count:100}));near(a,400);near(N,100);
 }
 near(values(calc('belt',{d:100,D:100,a:300}))[0],600+Math.PI*100);
 assert.throws(()=>calc('chain',{count:17}));
});
test('kinematic constraints solve compound planetary and branches with power closure',()=>{
 const r=calc('network');near(values(r)[0],-8);near(values(r)[2],62.5);near(r.details[2].rows[0][1],0);
 const branch=calc('network',{output:2,load:60,rows:[{a:1,b:2,c:0,z:20,w:40,t:0},{a:3,b:1,c:0,z:60,w:20,t:90}]});
 near(values(branch)[2],60);
 assert.throws(()=>calc('network',{output:2,rows:[{a:1,b:2,c:0,z:20,w:40,t:0},{a:1,b:2,c:0,z:20,w:40,t:0}]}));
});
test('two-plane FE shaft matches a simply supported circular beam with central load',()=>{
 const row=(x,support,fy=0,fz=0)=>({x,d:30,di:0,support,fy,fz});
 const r=calc('beam',{rows:[row(0,1),row(200,0,-300,400),row(400,1)]});
 near(values(r)[0],500*400**3/(48*210000*Math.PI*30**4/64));
 near(values(r)[2],50);near(r.details[0].rows[0][5],250);
 assert.throws(()=>calc('beam',{rows:[row(0,1),row(500,0)]}));
});
test('fatigue block counts wheel revolutions with ratio and rejects unmodelled torque reversal',()=>{
 const r=calc('gearlife',{ref:100,h1:100,f1:100,h2:100,f2:100,ratio:2,series:'0;100;600\n60;0;0',rows:Array.from({length:4},()=>({s:100,N:36000,k:3}))});
 near(values(r)[0],1);near(r.details[0].rows[2][1],300);
 assert.throws(()=>calc('gearlife',{series:'0;10;50\n1;-10;50\n2;0;0'}),/Реверс/);
});
test('journal pressure integral recovers the load and pad load matches 1D analytical integration',()=>{
 const r=calc('journal'),pts=r.plot.series[0][1];
 let x=0,y=0;
 for(let i=1;i<pts.length;i++){
  const [a,p]=pts[i-1],[b,q]=pts[i],w=(b-a)*Math.PI/180*.03*.024*2/3*1e6;
  x+=w*(p*Math.cos(a*Math.PI/180)+q*Math.cos(b*Math.PI/180))/2;
  y+=w*(p*Math.sin(a*Math.PI/180)+q*Math.sin(b*Math.PI/180))/2;
 }
 near(Math.hypot(x,y),2000,.004);
 const a=60e-6,b=25e-6;
 near(values(calc('pad'))[0],6*.025*5*.025**2*.1/(a-b)**2*(Math.log(a/b)-2*(a-b)/(a+b)));
 assert.throws(()=>calc('journal',{L:60}));
});
test('stress invariants for hydrostatic and pure shear states',()=>{
 near(values(calc('stress',{x:50,y:50,z:50,xy:0}))[0],0);
 const [v,t]=values(calc('stress',{x:0,y:0,z:0,xy:100}));
 near(v,100*Math.sqrt(3));near(t,200);
});
test('frictional synchronising and clutch losses equal kinetic energy change',()=>{
 const [time,M,n,Q]=values(calc('sync'));
 near(Q,.5*(.08*2400**2+.2*600**2-.28*n*n)*(Math.PI/30)**2);
 near(time*M,.08*(2400-n)*Math.PI/30);
 near(values(calc('clutch',{n1:700,n2:700}))[2],0);
});
test('involute span, splines, beveloid and crossed-axis limiting cases',()=>{
 near(values(calc('span',{count:4}))[0]-values(calc('span'))[0],values(calc('span'))[3]);
 near(values(calc('involuteSpline'))[0],45);
 const [, ,left,right]=values(calc('beveloid',{delta:0}));near(left,right);
 near(values(calc('crossed'))[1],90);
 near(calc('face').details[0].rows[1][3],-.5*Math.PI*725/30000);
});
test('external and internal meshes have opposite clearance gradient',()=>{
 const a=calc('meshfit',{center:0}).nominal;
 assert.ok(calc('meshfit',{center:a+.01}).clearance>0);
 const inner=guide.cases.find(c=>c.key==='inner').input;
 assert.ok(calc('meshfit',{...inner,center:230.93}).clearance<0);
});
test('variable drive produces two closed DXF pitch curves and constant ratio at e=0',()=>{
 const r=calc('variable',{e:0});
 near(values(r)[3],2.5,4e-6);near(values(r)[2],0);
 const [p,q]=r.centrodes;near(p[0][0],q[0][0]);
 assert.equal(E.gearDxf(p,'pitch',q).split('LWPOLYLINE').length,3);
});
test('power-law regression recovers a known fatigue curve',()=>{
 const r=calc('polymer',{rows:[10,20,40].map(stress=>({stress,life:1e12/stress**4}))});
 near(values(r)[2],4);near(values(r)[3],1);
});
test('six system templates solve simultaneously and conserve power',()=>{
 const ratios=[3,12,-2.5,-8,16,-8];
 assert.equal(guide.systems.length,ratios.length);
 guide.systems.forEach((s,i)=>{
  const r=calc('network',{...s,input:1,n:1000,load:500});
  near(values(r)[0],ratios[i]);near(r.details[2].rows[0][1],0);
 });
});
test('planetary zero shifts are invariant to helix angle at transverse reference center',()=>{
 const r=calc('shiftplanet',{s:40,p:20,r:80,m:2,beta:30,a:60/Math.cos(Math.PI/6),xp:0});
 near(values(r)[1],0);near(values(r)[2],0);
});
