'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {sliderCrank}=require('../src/engine');
const {compile,normalize,presets}=require('../src/mechanism');
const close=(v,expected,tol=1e-6)=>assert.ok(Math.abs(v-expected)<tol,v+' ≠ '+expected);
const check=(sys,state)=>{
  for(const {a,b,length} of sys.bars){
    const u=state.p[a],v=state.p[b];
    close(Math.hypot(u.x-v.x,u.y-v.y),length,1.1e-8);
  }
};

test('TMM counts grounded, open, floating and fixed systems',()=>{
  for(const [name,W] of Object.entries({rocker:1,crank:1,arm:2,rod:3,brace:0,empty:0})){
    const sys=compile(presets[name]());
    assert.equal(sys.W,W);assert.equal(sys.mobility,W);assert.equal(sys.drives.length,W);
    assert.equal(sys.floating,Number(name==='rod'));
  }
  const {n,R,P}=compile(presets.crank());
  assert.deepEqual([n,R,P],[3,3,1]);
});
test('Slider position and velocity agree with the analytical engine through both dead centres',()=>{
  const sys=compile(presets.crank(30,100,0));let s=sys.home;
  for(let theta=0;theta<=360;theta+=3){
    const a=sliderCrank({radius:30,rod:100,theta,rpm:10});
    const result=sys.move(s,0,theta);assert.equal(result.blocked,false);s=result.state;
    check(sys,s);close(s.p[2].x,a.x);close(s.p[1].y,a.pinY);
    const v=sys.velocity(s,0);
    close(v[2].x*60,a.velocity);close(v[2].y,0);
  }
});
test('Oblique guide stays fixed and can drive the crank inside its travel',()=>{
  const model=presets.crank(40,140,90);
  for(const p of model.nodes){[p.x,p.y]=[-p.y,p.x];p.angle=90;}
  const sys=compile(model,'s2');
  assert.equal(sys.drives[0].name,'Δs C');
  const moved=sys.move(sys.home,0,20);
  assert.equal(moved.blocked,false);check(sys,moved.state);
  close(moved.state.p[2].y-model.nodes[2].y,20);close(moved.state.p[2].x,0);
  const end=sys.move(moved.state,0,90);
  assert.equal(end.blocked,true);check(sys,end.state);assert.ok(end.state.p[2].y<=180.00001);
});
test('Four-bar closes after a complete forward and reverse turn',()=>{
  const sys=compile(presets.rocker());let s=sys.home;
  for(const sign of [1,-1]){
    for(let i=0;i<120;i++){
      const r=sys.move(s,0,s.values[0]+3*sign);
      assert.equal(r.blocked,false);check(sys,r.state);s=r.state;
    }
    s.p.forEach((v,i)=>{close(v.x,sys.home.p[i].x);close(v.y,sys.home.p[i].y);});
  }
});
test('Second absolute arm angle moves only the distal joint and respects the first input',()=>{
  const sys=compile(presets.arm());
  const s=sys.move(sys.home,0,-10).state;
  const r=sys.move(s,1,145);
  assert.equal(r.blocked,false);check(sys,r.state);
  close(s.p[1].x,r.state.p[1].x);close(s.p[1].y,r.state.p[1].y);
  close(sys.velocity(s,1)[1].x,0);assert.equal(r.state.values[0],-10);
});
test('Instantaneous mode at singularity does not imply finite mobility',()=>{
  const m=presets.brace();m.nodes[1].y=0;
  const sys=compile(m);
  assert.equal(sys.W,0);assert.equal(sys.mobility,1);
  assert.equal(sys.move(sys.home,0,10).blocked,true);
});
test('Compound joint counts, isolated points and redundant constraints',()=>{
  const m=presets.arm();
  m.nodes.push({x:0,y:100,type:'hinge'},{x:0,y:30,type:'fixed'});
  m.links.push({a:1,b:3});
  const s=compile(m);
  assert.equal(s.isolated,1);assert.equal(s.R,3);assert.equal(s.W,3);
  const rigid=presets.brace();rigid.links.push({a:0,b:2});
  const t=compile(rigid);assert.equal(t.W,-1);assert.equal(t.mobility,0);
});
test('Decline invalid imported schemes before modifying project data',()=>{
  for(const bad of [null,{}, {nodes:Array(33).fill({}),links:[]},
    {...presets.arm(),links:[{a:1,b:1}]},{...presets.arm(),links:[{a:1,b:0},{a:0,b:1}]},
    {...presets.arm(),links:[{a:9,b:1}]},{nodes:[{x:NaN,y:0,type:'hinge'}],links:[]},
    {nodes:[{x:0,y:0,type:'text'}],links:[]}]){
    assert.throws(()=>normalize(bad));
  }
  assert.deepEqual(normalize(JSON.parse(JSON.stringify(presets.arm()))),presets.arm());
});
