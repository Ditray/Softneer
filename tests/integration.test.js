'use strict';
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const test=require('node:test');
const assert=require('node:assert/strict');
const project=require('../src/project');
const study=require('../src/study');
const read=f=>fs.readFileSync(path.resolve(__dirname,'..',f),'utf8');

function loadWorkspace() {
  const box=vm.createContext({structuredClone,TextDecoder,TextEncoder});
  const scripts=[...read('index.html').matchAll(/<script defer src="(src\/[^"]+)"/g)];
  const run=f=>vm.runInContext(read(f),box,{filename:f});
  for(const [,f] of scripts) if(f!=='src/app.js')run(f);
  return box;
}
const tools=loadWorkspace().SoftneerTools;
test('browser and background worker load the same set of calculation modules',()=>{
  const worker=vm.createContext({structuredClone,TextEncoder,TextDecoder});
  worker.self=worker;
  worker.importScripts=(...args)=>args.forEach(f=>vm.runInContext(read('src/'+f),worker,{filename:f}));
  vm.runInContext(read('src/worker.js'),worker);
  assert.equal(Object.keys(tools).length,71);
  assert.deepEqual(Object.keys(worker.SoftneerTools),Object.keys(tools));
  for(const [id,m] of Object.entries(tools)){
    const input=project.parseDraft(m,project.defaultInput(m),id);
    const values=m.metrics(m.calc(input));
    const param=study.parameters(m,input)[0];
    const metric=values.find(v=>Number.isFinite(v.value));
    if(!metric || !param) continue;
    let response;
    worker.postMessage=point=>{response=point};
    worker.onmessage({data:{id,input,parameter:param,metric,values:[param.value]}});
    assert.equal(response.y, metric.value, id);
  }
});
test('all default calculations round-trip through the version 1 project format',()=>{
  const calculations=Object.fromEntries(Object.entries(tools).map(([id,t])=>[id,project.defaultInput(t)]));
  const parsed=project.decode(JSON.parse(JSON.stringify({version:1,format:'softneer-project',calculations})),tools);
  assert.equal(parsed.length,71);
  for (const [id,draft] of parsed) assert.equal(JSON.stringify(draft),JSON.stringify(calculations[id]),id);
});
test('old projects still import and exclude unknown fields and sections',()=>{
  const value={format:'softneer-project',version:1,calculations:{helical:{module:'1,5',z1:27,extra:99},unknown:{x:1}}};
  const [[id,data,variants]]=project.decode(value,tools);
  assert.equal(id,'helical');assert.equal(data.z1,27);
  assert.equal(project.parseDraft(tools[id],data,id).module,1.5);
  assert(!('extra' in data));assert.equal(variants.length,0);
});
test('invalid assembly tables cannot be silently replaced by the reference design',()=>{
  assert.throws(()=>project.decode({format:'softneer-project',version:1,calculations:{assembly:{rows:[null]}}},tools),/таблица/);
});
test('assembly retains cycle and gear selection, variants retain coordinates',()=>{
  const data=project.defaultInput(tools.assembly);
  data.cycle='1 / 20\n2 / 30 / 6,5 / 960\n2 / 50 / 12 / -1800';
  data.mode=2;
  const joint=project.defaultInput(tools.joint);
  joint.rows[0].x=-75;
  const value={format:'softneer-project', version:1,calculations:{assembly:data,joint},variants:{joint:[{name:'A',data:joint}]}};
  const decoded=project.decode(value,tools);
  const a=decoded.find(r=>r[0]==='assembly')[1],j=decoded.find(r=>r[0]==='joint');
  assert.equal(a.cycle,data.cycle);assert.equal(a.mode,2);
  assert.equal(j[2][0].data.rows[0].x,-75);
  assert.doesNotThrow(()=>tools.assembly.calc(project.parseDraft(tools.assembly,a,'assembly')));
});

test('motion angle is restored independently for each comparison variant',()=>{
  const vals={version:1,format:'softneer-project',calculations:{motion:{theta:72}},variants:{motion:[{name:'B',data:{theta:15}}]}};
  const [[id,a,b]]=project.decode(vals,tools);
  assert.equal(project.parseDraft(tools.motion,a,id).theta,72);
  assert.equal(project.parseDraft(tools.motion,b[0].data,id).theta,15);
});

test('limits are stable when recomputed at machine precision',()=>{
  const circuit=tools.circuit;
  const p={...project.defaultInput(circuit),maxPressure:10};
  const nominal=circuit.calc(p).torqueLimit;
  assert.equal(circuit.calc({...p,loadTorque:nominal}).pressureReserve,0);
  assert.ok(circuit.calc({...p,loadTorque:nominal+1e-8}).pressureReserve<0);
  const a=tools.assembly, q={...project.defaultInput(a),rpm:1650,power:9};
  const target=a.calc(q).active.minLife;
  assert.equal(a.calc({...q,target}).active.exceeded,0);
  assert.ok(a.calc({...q,target:target+0.001}).active.exceeded>0);
});

test('invalid numeric fields in a user table never fall back to a sample loading case',()=>{
  for (const [id,key] of [['assembly','d'],['joint','f'],['circuit','diameter']]) {
    const data=project.defaultInput(tools[id]);
    for(const broken of [null,{},'9'.repeat(151)]) {
      data.rows[0][key]=broken;
      assert.throws(()=>project.decode({format:'softneer-project',version:1,calculations:{[id]:data}},tools),/строка 1/);
    }
  }
});
