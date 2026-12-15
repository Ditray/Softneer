'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../src/study');
const input = {d:2, rows:[{x:3},{x:7}], mode:'A'};
const model = {fields:[{key:'d'}, {key:'mode', options:[]}], rows:{fields:[{key:'x'}]},
  calc(p){ if (p.rows[0].x < 0) throw new RangeError('bad'); return {a:p.d*p.rows[0].x}; },
  metrics:r=>[{label:'L',value:r.a,unit:'мм'}]};
test('study includes table coordinates, keeps other rows and source intact',()=>{
  const keys=S.parameters(model,input);
  assert.equal(keys.length,3);
  const x = S.change(input,keys[1],5);
  assert.deepEqual(x.rows,[{x:5},{x:7}]);
  assert.equal(input.rows[0].x,3);
  const m={label:'L',unit:'мм'};
  assert.equal(S.point(model,input,keys[1],5,m).y,10);
  assert.deepEqual(S.point(model,input,keys[1],-1,m),{x:-1,y:null,note:'bad'});
  assert.equal(S.point(model,input,keys[1],2,{...m,unit:'м'}).y,null);
});
test('integer sampling has distinct points and includes endpoints',()=>{
  assert.deepEqual(S.series({start:0,end:7,count:4,integer:true}),[0,2,5,7]);
  for (const count of [1,4.2,102,NaN]) assert.throws(()=>S.series({start:0,end:100,count}));
  assert.throws(()=>S.series({start:1,end:3,count:4,integer:true}));
});
test('CSV retains localized numbers and protects formulas in textual cells',()=>{
  const csv=S.csv([{x:-2.3,y:null,note:'=A1;"a"'}],'X','Y');
  assert.match(csv,/-2,3;"";"'=A1;""a"""/);
});
