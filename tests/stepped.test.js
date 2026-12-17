'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const S=require('../src/stepped');
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-8, x+' != '+y);
function basic(){return S.importFromShaft({span:300,diameter:25,torque:100,young:210,rpm:500,rows:[{x:150,fy:-1000,fz:0}]});}
test('Closed form bending, slope and torsional rotation',()=>{
 const r=S.solve(basic()),I=Math.PI*25**4/64;
 near(r.deflection,1000*300**3/(48*210000*I));
 near(r.supports[0].slopeY,-1000*300**2/(16*210000*I));
 near(r.twist,100000*300/(2*81000*I));near(r.supports[0].fy,500);
});
test('Third support reproduces compatibility, equilibrium and contact indentation',()=>{
 for(const type of ['rigid','linear','ball','roller']){
   const p=S.defaults();p.supports.splice(1,0,{x:120,type,k:100});
   const r=S.solve(p),[a,m,b]=r.supports;
   near(a.fy,b.fy);near(a.fz+b.fz+m.fz,-1200);near(a.fy+b.fy+m.fy,3600);
   near(m.slopeY,0);near(m.slopeZ,0);
   near(Math.hypot(m.dy,m.dz),type==='rigid'?0:(m.force/1000)**({linear:1,ball:2/3,roller:.9}[type])/100);
   assert.throws(()=>S.exportShaft(p));
 }
});
test('Duty hour damage accumulates at the same section across cases',()=>{
 const p=basic(),r=S.solve(p),m={mode:1,percent:50,rpm:p.rpm,torque:p.T,fr:1,fa:0};
 near(S.solve({...p,cycle:true},[m,{...m,rpm:0}]).life/r.life,2);
 p.segments[0].bore=25;assert.throws(()=>S.solve(p));
});
test('Overhang sign and both sides of diameter change',()=>{
 const p=S.defaults();p.loads=[{x:0,fy:-100,fz:0}];
 const r=S.solve(p);near(r.supports[1].fy,-10);near(r.supports[0].fy,110);
 const q=r.curve.filter(v=>v.x===45);near(q[0].dy,q[1].dy);assert.ok(q[0].stress>q[1].stress);
});
