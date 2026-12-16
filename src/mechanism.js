// Planar linkages. Lengths in mm, angles in degrees at the API boundary.
(function(root) {
  'use strict';
  const rad=Math.PI/180, limit=1e5;
  const label=i=>i<26?String.fromCharCode(65+i):'A'+(i-25);
  const point=(x,y,type='hinge',angle=0)=>({x,y,type,angle});
  const chain=(...nodes)=>({nodes,links:nodes.slice(1).map((_,a)=>({a,b:a+1}))});
  const presets={
    rocker:()=>chain(point(0,0,'fixed'),point(30,40),point(165,105),point(200,0,'fixed')),
    crank:(r=40,l=140,theta=50)=>{
      const x=r*Math.cos(theta*rad), y=r*Math.sin(theta*rad);
      if(!(l>r&&r>0))throw Error('Шатун должен быть длиннее кривошипа.');
      return chain(point(0,0,'fixed'),point(x,y),point(x+Math.sqrt(l*l-y*y),0,'slider'));
    },
    arm:()=>chain(point(0,0,'fixed'),point(65,90),point(170,55)),
    rod:()=>chain(point(0,0),point(150,55)),
    brace:()=>chain(point(0,0,'fixed'),point(80,90),point(160,0,'fixed')),
    empty:()=>chain()
  };
  function normalize(m) {
    if(!Array.isArray(m?.nodes)||!Array.isArray(m.links)||m.nodes.length>32||m.links.length>48)
      throw Error('Схема ТММ должна содержать до 32 точек и 48 звеньев.');
    const nodes=m.nodes.map(p=>{
      if(!['hinge','fixed','slider'].includes(p?.type)||
        ![p.x,p.y,p.angle??0].every(v=>Number.isFinite(v)&&Math.abs(v)<=limit))
        throw Error('Проверьте тип, координаты и угол точки схемы ТММ (предел ±100 000).');
      return point(p.x,p.y,p.type,p.angle??0);
    });
    const used=new Set();
    const links=m.links.map(link=>{
      const a=link?.a,b=link?.b;
      if(!Number.isInteger(a)||!Number.isInteger(b)||!nodes[a]||!nodes[b]||a===b)
        throw Error('Звено должно соединять две разные точки.');
      const key=Math.min(a,b)+'-'+Math.max(a,b);
      if(used.has(key))throw Error('Эти точки уже соединены.');
      used.add(key);
      if(distance(nodes[a],nodes[b])<0.01)throw Error('Длина звена должна быть не менее 0,01 мм.');
      return {a,b};
    });
    return {nodes,links};
  }
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  const dot=(a,b)=>{
    let sum=0;
    for(let i=0;i<a.length;i++)sum+=a[i]*b[i];
    return sum;
  };
  // Incremental QR on the transposed constraint matrix. Apply the same row
  // operations to the RHS. Dependent equations are checked again by residual.
  function basis(size) {
    const rows=[],rhs=[];
    function add(row,value=0) {
      for(let pass=0;pass<2;pass++)for(let j=0;j<rows.length;j++){
        const f=dot(row,rows[j]);
        for(let i=0;i<size;i++)row[i]-=f*rows[j][i];
        value-=f*rhs[j];
      }
      const norm=Math.sqrt(dot(row,row));
      if(norm<1e-8)return false;
      rows.push(row.map(v=>v/norm));rhs.push(value/norm);
      return true;
    }
    function solution(){
      const result=new Float64Array(size);
      rows.forEach((row,j)=>row.forEach((v,i)=>result[i]+=v*rhs[j]));
      return result;
    }
    return {add,solution,get rank(){return rows.length;}};
  }
  function compile(model,preferred) {
    const {nodes,links}=normalize(model);
    const near=nodes.map(()=>[]);
    const bars=links.map(({a,b})=>{
      near[a].push(b);near[b].push(a);
      return {a,b,length:distance(nodes[a],nodes[b])};
    });
    let size=0,R=0,P=0,isolated=0,groups=0,floating=0;
    const visited=new Set();
    // Columns map reduced coordinates to Cartesian displacements.
    const axes=nodes.map(({type,angle},i)=>{
      if(!near[i].length){isolated++;return [];}
      if(!visited.has(i)){
        groups++;
        const stack=[i];let grounded=false;
        while(stack.length){
          const j=stack.pop();
          if(visited.has(j))continue;
          visited.add(j);stack.push(...near[j]);
          if(nodes[j].type!=='hinge')grounded=true;
        }
        if(!grounded)floating++;
      }
      R+=near[i].length-(type==='hinge'?1:0);
      if(type==='fixed')return [];
      if(type==='slider'){
        P++;return [[size++,Math.cos(angle*rad),Math.sin(angle*rad)]];
      }
      return [[size++,1,0],[size++,0,1]];
    });
    const n=bars.length+P,W=3*n-2*(R+P);
    function points(q,velocity=false){
      return nodes.map((p,i)=>{
        let x=velocity?0:p.x,y=velocity?0:p.y;
        for(const [j,u,v] of axes[i]){x+=q[j]*u;y+=q[j]*v;}
        return {x,y};
      });
    }
    function gradient(a,b,x,y){
      const row=new Float64Array(size);
      for(const [j,u,v] of axes[a])row[j]-=u*x+v*y;
      for(const [j,u,v] of axes[b])row[j]+=u*x+v*y;
      return row;
    }
    const candidates=[];
    function rotation(a,b,length){
      candidates.push({id:'r'+a+'-'+b,name:'φ '+label(a)+label(b),unit:'°',scale:length*rad,
        value:p=>Math.atan2(p[b].y-p[a].y,p[b].x-p[a].x)/rad,
        row:p=>{
          const k=length/distance(p[a],p[b])**2;
          return gradient(a,b,(p[a].y-p[b].y)*k,(p[b].x-p[a].x)*k);
        }});
    }
    function translation(i,j,index){
      const key=nodes[i].type==='slider'?'s':index?'y':'x';
      candidates.push({id:key+i,name:'Δ'+key+' '+label(i),unit:'мм',scale:1,
        value:(_,q)=>q[j],row:()=>{const r=new Float64Array(size);r[j]=1;return r;}});
    }
    for(const {a,b,length} of bars){
      if(nodes[b].type==='fixed')rotation(b,a,length);else rotation(a,b,length);
    }
    axes.forEach((cols,i)=>cols.forEach(([j],k)=>translation(i,j,k)));
    function priority(c){
      if(c.id===preferred)return -1;
      if(c.id.startsWith('r'))return nodes[Number(c.id.slice(1).split('-')[0])].type==='fixed'?0:2;
      return c.id.startsWith('s')?1:3;
    }
    candidates.sort((a,b)=>priority(a)-priority(b));
    function constraints(p,linear=false){
      const system=basis(size);let error=0;
      for(const {a,b,length} of bars){
        const d=distance(p[a],p[b]);
        if(!Number.isFinite(d)||d<1e-7)return null;
        const residual=length-d;
        error=Math.max(error,Math.abs(residual));
        system.add(gradient(a,b,(p[b].x-p[a].x)/d,(p[b].y-p[a].y)/d),linear?0:residual);
      }
      return {system,error};
    }
    const zero=new Float64Array(size),base=constraints(nodes).system,rank=base.rank;
    const drives=candidates.filter(c=>base.rank<size&&base.add(c.row(nodes)));
    const home={q:zero,p:points(zero),values:drives.map(c=>c.value(nodes,zero))};
    const span=Math.max(1,...bars.map(b=>b.length));
    function solve(p,q,targets,active=-1){
      const matrix=constraints(p,active>=0);
      if(!matrix||matrix.system.rank!==rank)return null;
      const {system}=matrix;let error=matrix.error;
      for(const [i,c] of drives.entries()){
        let delta=targets[i]-c.value(p,q);
        if(c.unit==='°')delta-=360*Math.round(delta/360);
        const rhs=(active<0?delta:Number(active===i))*c.scale;
        error=Math.max(error,Math.abs(rhs));
        if(!system.add(c.row(p),rhs))return null;
      }
      return {dq:system.solution(),error};
    }
    function velocity(state,index){
      if(!drives[index])return null;
      const step=solve(state.p,state.q,state.values,index);
      return step&&points(step.dq,true);
    }
    // Local continuation only. Keep the last converged assembly on failure.
    function step(state,index,delta){
      const target=state.values.slice();target[index]+=delta;
      let {p,q}=state;
      for(let k=0;k<16;k++){
        const result=solve(p,q,target);
        if(!result||!Number.isFinite(result.error))break;
        if(result.error<1e-8)return {p,q,values:target};
        q=q.map((v,i)=>v+result.dq[i]);p=points(q);
        if(p.some((v,i)=>distance(v,state.p[i])>span*0.15))break;
      }
      return null;
    }
    function move(state,index,value,onStep){
      if(!drives[index]||!Number.isFinite(value))throw Error('Недопустимый привод или положение.');
      const total=value-state.values[index];
      const count=Math.ceil(Math.abs(total)/(drives[index].unit==='°'?2:span/60));
      if(count>720)throw Error('Слишком большое перемещение. Уменьшите шаг.');
      for(let k=count;k>0;k--){
        const next=step(state,index,(value-state.values[index])/k);
        if(!next)return {state,blocked:true};
        state=next;
        onStep?.(state);
      }
      return {state,blocked:false};
    }
    return {bars,drives,home,span,move,velocity,rank,size,W,R,P,n,isolated,groups,floating,mobility:size-rank};
  }
  const api={compile,normalize,presets,label};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  else root.SoftneerMechanism=api;
})(globalThis);
