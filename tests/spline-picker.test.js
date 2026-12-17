'use strict';
const {catalog,search,patch,normalize}=require('../src/spline-picker');
const assert=require('node:assert/strict');
const test=require('node:test');
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' vs '+b);
test('Spline catalogue has unique identities and transferable dimensions',()=>{
  assert.equal(new Set(catalog.map(v=>v.key)).size,catalog.length);
  for(const v of catalog){
    assert.ok(v.s>0&&v.s<v.m*Math.PI&&v.db<v.d);
    if(v.std==='ansi')continue;
    assert.ok(v.da>v.Da&&v.Da>0);
    if(v.D)close(v.maxHeight,.9*v.m);
    const p=patch(v.key,{std:v.std});
    close(p.space,p.s);assert.equal(p.sTol,0);assert.equal(p.eTol,0);
  }
});
test('Reverse lookup uses distinct reference, shaft and pitch diameters',()=>{
  const [v]=search({std:'gost',diameter:39.6,ref:'da',z:18});
  assert.equal(v.key,'gost/40/2/18');
  close(v.d,36);close(v.Da,36);close(v.x,.45);
  assert.ok(search({std:'din',diameter:60,m:4}).some(s=>s.z===13));
  assert.ok(search({std:'din',diameter:60,m:4}).some(s=>s.z===14));
  assert.equal(search({std:'din',diameter:39.6,ref:'D'}).length,0);
  assert.equal(search({std:'din',diameter:39.6,ref:'D',tolerance:.5})[0].D,40);
});
test('Pressure check uses working height, length and participating fraction',()=>{
  const input={z:18,m:2,L:20,T:100,h:1,fraction:.5,limit:30};
  const v=search(input)[0];
  close(v.p,200000/(36*18*20*.5));close(v.required,20*v.p/30);
  close(v.capacity,100*30/v.p);
  assert.equal(search({...input,onlyPassing:true,T:200}).length,0);
  assert.throws(()=>patch(v.key,{...input,h:2}));
});
test('Spline tolerances are signed offsets from nominal, in micrometres',()=>{
  const p=patch('gost/40/2/18',{sMin:-30,sMax:-10,eMin:5,eMax:25});
  close((p.space-p.eTol-p.s-p.sTol)*1000,15);
  close((p.space+p.eTol-p.s+p.sTol)*1000,55);
  for(const invalid of [{eMax:-2},{T:-2},{fraction:1.1},{z:2.5},{selected:'invalid'},{std:'bogus'}]){
    assert.throws(()=>normalize(invalid));
  }
});
test('ISO 4156-2 example and ANSI DP conversion require distinct height rules',()=>{
  const v=search({std:'iso',ref:'d',diameter:3})[0];
  close(v.da,3.5);close(v.Da,2.72);
  const a=search({std:'ansi',diameter:null,z:13})[0];
  close(a.d,20.6375);assert.equal(a.p,null);
  assert.throws(()=>patch(a.key,{std:'ansi'}));
  close(patch(a.key,{std:'ansi',h:1}).m,25.4/16);
});
