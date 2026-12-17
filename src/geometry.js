// Model space is right-handed, in mm. Local shaft Z can be inclined about Y.
// Only this adapter knows the calculation result shapes. No DOM or rendering.
(function(root) {
  'use strict';
  const engine=typeof module==='object'?require('./engine'):root.SoftneerEngine;
  const pi=Math.PI, tau=2*pi, rad=pi/180;
  const blue=0x5ca7ed, gold=0xf5ae53, steel=0xacc5d7, dark=0x476483, mint=0x43cbb7;
  const supported=['gear','helical','bevel','assembly','motion','hydraulic','compression','extension'];
  const circle=(r,n=48)=>Array.from({length:n},(_,i)=>[r*Math.cos(tau*i/n),r*Math.sin(tau*i/n)]);

  // The input shaft returns first. The complete train returns when each
  // cumulative speed ratio has advanced by an integer number of turns.
  // BigInt keeps the LCM exact for long branches with coprime tooth counts.
  function rotationClock(meshes){
    function gcd(a,b){while(b)[a,b]=[b,a%b];return a;}
    const speeds=new Map([[1,[1n,1n]]]);
    let turns=1n;
    for(const {from=1,to=2,z1,z2} of meshes){
      const [a,b]=speeds.get(from);
      const num=a*BigInt(z1),den=b*BigInt(z2),common=gcd(num,den);
      speeds.set(to,[num/common,den/common]);
      turns=turns/gcd(turns,den/common)*(den/common);
    }
    const period=Number(turns);
    let turn=0,phase=0;
    return {
      get angle(){return turn*tau+phase;},
      get degrees(){return phase/rad;},
      get label(){return '↻ '+(turn+1)+'/'+(turns>99999n?'…':turns);},
      title:'В начало цикла · оборотов ведущего вала до повтора — '+turns,
      get turns(){return turns;},
      seek(degrees){phase=degrees*rad;},
      reset(){turn=phase=0;},
      advance(delta){
        phase+=delta;
        if(phase>=tau){
          turn=(turn+Math.floor(phase/tau))%period;
          phase%=tau;
        }
      }
    };
  }

  // Connect two closed loops by strips. Keep indexed vertices shared across faces.
  function mesh(color) {
    const xyz=[],faces=[];
    function ring(points) {
      const first=xyz.length/3;
      for(const p of points)xyz.push(...p);
      return {first,n:points.length};
    }
    function join(a,b) {
      for(let i=0;i<a.n;i++){
        const j=(i+1)%a.n;
        faces.push(a.first+i,a.first+j,b.first+i,b.first+i,a.first+j,b.first+j);
      }
    }
    function done(){return {xyz:new Float32Array(xyz),faces:new Uint32Array(faces),color};}
    return {ring,join,done};
  }
  function solid(points,hole,width,color,twist=0,layers=1){
    const m=mesh(color);
    let last,start;
    for(let i=0;i<=layers;i++){
      const f=i/layers-.5, c=Math.cos(f*twist), s=Math.sin(f*twist);
      const rim=m.ring(points.map(([x,y])=>[x*c-y*s,y*c+x*s,f*width]));
      if(last)m.join(last,rim);
      last=rim;
      if(i===0||i===layers){
        const inner=m.ring(points.map(([x,y])=>{
          const k=hole/(Math.hypot(x,y)||1);
          return [(x*c-y*s)*k,(y*c+x*s)*k,f*width];
        }));
        m.join(inner,rim);
        if(start)m.join(start,inner);
        else start=inner;
      }
    }
    return m.done();
  }
  function tube(r,bore,w,color){return solid(circle(r),bore,w,color)}
  function box(w,h,d,color){return solid([[-w,-h],[w,-h],[w,h],[-w,h]].map(p=>p.map(x=>x/2)),0,d,color)}
  function cog(g,alpha,width,bore,beta,color,outline){
    if(!(g.root>bore && bore>=0))throw Error('Диаметр вала достигает окружности впадин. Проверьте сечение.');
    const poly=outline||engine.gearOutline(g,alpha);
    const step=poly.length/g.z,offset=step===50?1:0;
    // Keep both ends of each involute and the short radial root transitions.
    const path=poly.filter((_,i)=>{
      const j=i%step-offset;
      return j<=0 || j===42+offset || (j<=18?j%3===0:j<=24?j%2===0:j<=42?j%3===0:j%2===0);
    });
    const twist=width*Math.tan(beta)/g.radius;
    const layers=Math.max(1,Math.ceil(Math.abs(twist)*g.z*0.8));
    if(layers>96||layers*path.length>80000)throw Error('Велик угол закрутки по ширине венца. Для этой геометрии доступен профиль 2D.');
    return solid(path,bore,width,color,twist,layers);
  }
  // Straight teeth along generators from a common apex. Approximate
  // the transverse flank on the developed back cone of each wheel.
  function bevelRim(wheel,p,R,color){
    const delta=wheel.angle*rad,s=Math.sin(delta),c=Math.cos(delta);
    const m=mesh(color),z=wheel.z,alpha=p.angle*rad;
    const virtualRadius=z/(2*c),base=virtualRadius*Math.cos(alpha);
    const inv=t=>Math.tan(t)-t;
    const half=h=>{
      const t=Math.acos(Math.min(1,base/(virtualRadius+h)));
      return clampAngle(pi/(2*z)+(inv(alpha)-inv(t))/c,z);
    };
    function clampAngle(a,count){return Math.max(.04,Math.min(.96,a*count/pi))*pi/count;}
    const path=[];
    for(let i=0;i<z;i++){
      const center=tau*i/z;
      for(const sign of [-1,1]){
        for(let j=0;j<=5;j++){
          const h=-1.25+.45*(sign<0?j:5-j);
          path.push([center+sign*half(h),h*p.module]);
        }
      }
    }
    const k=1-p.width/R,bore=k*(R*s-1.25*p.module*c)*.32;
    const rings=[1,k].map(f=>{
      const edge=m.ring(path.map(([a,h])=>{
        const radius=f*(R*s+h*c);
        return [radius*Math.cos(a),radius*Math.sin(a),f*(R*c-h*s)];
      }));
      const rear=f*(R*c+1.25*p.module*s);
      const inner=m.ring(path.map(([a])=>[bore*Math.cos(a),bore*Math.sin(a),rear]));
      const shoulder=f*(R*s-1.3*p.module*c);
      const root=m.ring(path.map(([a])=>[shoulder*Math.cos(a),shoulder*Math.sin(a),rear]));
      m.join(edge,root);
      m.join(root,inner);
      return {edge,inner};
    });
    m.join(rings[0].edge,rings[1].edge);
    m.join(rings[0].inner,rings[1].inner);
    return m.done();
  }
  function spring(d,D,turns,height){
    if(turns>180 || height<=d)throw Error('Вне диапазона 3D-модели пружины.');
    const m=mesh(mint),R=D/2,r=d/2,steps=Math.ceil(turns*42),pitch=(height-d)/(turns*tau);
    let prev;
    for(let i=0;i<=steps;i++){
      const t=i/steps*turns*tau, c=Math.cos(t),s=Math.sin(t),n=Math.hypot(pitch,R);
      const section=m.ring(circle(r,10).map(([a,b])=>[(R+a)*c+b*s*pitch/n,(R+a)*s-b*c*pitch/n,
        pitch*(t-turns*pi)+b*R/n]));
      if(prev)m.join(prev,section);
      prev=section;
    }
    return m.done();
  }
  function build(id,p,r,profiles={}){
    const parts=[],notes=[];
    const put=(shape,x,y,z,angle=0,ratio=0)=>parts.push({...shape,x,y,z,angle,ratio});
    let size,center=[0,0,0],kind='rotation',rpm=p.rpm,tilt=.42,yaw=-.48;
    function pair(a,b,alpha,width,beta,pos,phi,v,ratio,bores,outlines={}){
      const offset=phi+pi+pi/b.z;
      const coords=[pos,[pos[0]+v*Math.cos(phi),pos[1]+v*Math.sin(phi),pos[2]]];
      for(const [j,g] of [a,b].entries()){
        const speed=j?-ratio*a.z/b.z:ratio,theta=j?offset:phi;
        const hole=bores?.[j]??g.root*.26;
        const color=j?blue:gold;
        put(cog(g,alpha,width,hole,j?-beta:beta,color,j?outlines.wheel:outlines.pinion),...coords[j],theta,speed);
        if(!bores){
          put(tube(g.root*.47,hole,width*1.14,color),...coords[j],theta,speed);
          put(tube(g.root*.81,g.root*.77,width*1.012,color),...coords[j],theta,speed);
        }
        // A radial witness mark makes slow rotation of a symmetric part legible.
        if(hole<g.root*.69){
          const mark=box(.23*g.root,.034*g.root,.012*width,dark);
          for(let k=0;k<mark.xyz.length;k+=3)mark.xyz[k]+=g.root*.78;
          put(mark,coords[j][0],coords[j][1],pos[2]+width*.504,theta,speed);
        }
      }
    }
    if(id==='gear'||id==='helical'){
      const width=p.width??p.module*8;
      pair(r.pinion,r.wheel,r.alpha,width,(p.helix||0)*rad,[0,0,0],0,r.center,1,null,profiles);
      center[0]=(r.center+r.wheel.tip-r.pinion.tip)/2;
      size=Math.hypot(r.center+r.pinion.tip+r.wheel.tip,width);
      notes.push('z₁ '+p.z1+'  /  z₂ '+p.z2, 'a = '+r.center.toLocaleString('ru-RU',{maximumFractionDigits:3})+' мм',
        id==='gear'?'Ширина 8m и отверстия условны':'Отверстия и ступицы условны');
    }else if(id==='bevel'){
      const sigma=p.axes*rad;
      put(bevelRim(r.p,p,r.outer,gold),0,0,0,0,1);
      put({...bevelRim(r.g,p,r.outer,blue),axis:sigma},0,0,0,pi+pi/p.z2,-p.z1/p.z2);
      const bounds=[[],[],[]];
      for(const part of parts){
        const a=part.axis||0,s=Math.sin(a),c=Math.cos(a);
        for(let i=0;i<part.xyz.length;i+=3){
          const radius=Math.hypot(part.xyz[i],part.xyz[i+1]),z=part.xyz[i+2];
          bounds[0].push(z*s-radius*c,z*s+radius*c);
          bounds[1].push(-radius,radius);
          bounds[2].push(z*c-radius*s,z*c+radius*s);
        }
      }
      center=bounds.map(v=>(Math.min(...v)+Math.max(...v))/2);
      size=Math.max(...bounds.map(v=>Math.max(...v)-Math.min(...v)))*1.39;
      yaw=pi-sigma/2;tilt=.56;
      notes.push('Σ = '+p.axes+'°', 'z₁ / z₂ = '+p.z1+' / '+p.z2,'Профиль приближённый, отверстия условны');
    }else if(id==='assembly'){
      const {shafts,meshes}=r.active;
      const shaft=n=>shafts.find(s=>s.id===n);
      const span=p.span;
      let minX=0,maxX=0,minY=0,maxY=0;
      for(const s of shafts){
        put(tube(s.d/2,0,span*1.1,steel),s.y,s.z,0,0,s.rpm/p.rpm);
        for(const z of [-span/2,span/2])put(tube(s.d*.7,s.d/2,span*.055,dark),s.y,s.z,z);
      }
      for(const m of meshes){
        const a=shaft(m.from),b=shaft(m.to);
        pair(m.pinion,m.wheel,p.alpha*rad,m.width,0,[a.y,a.z,m.x-span/2],m.angle*rad,
          m.center,m.rpmIn/p.rpm,[a.d/2,b.d/2]);
        for(const [s,g] of [[a,m.pinion],[b,m.wheel]]){
          minX=Math.min(minX,s.y-g.tip);maxX=Math.max(maxX,s.y+g.tip);
          minY=Math.min(minY,s.z-g.tip);maxY=Math.max(maxY,s.z+g.tip);
        }
      }
      center=[(minX+maxX)/2,(minY+maxY)/2,0];
      size=Math.hypot(maxX-minX,maxY-minY,span);
      yaw=-.7;tilt=.58;
      notes.push('Режим '+p.mode,'Валов '+shafts.length,'Включённые пары · опоры условны');
    }else if(id==='motion'){
      const a=p.radius,b=p.rod;
      kind='slider';size=b+3.6*a;center=[b/2,0,0];yaw=-.22;tilt=.33;
      put(box(b+2*a,.15*a,.5*a,dark),b/2,-.55*a,-.6*a);
      put(tube(.84*a,0,.26*a,steel),0,0,-.55*a);
      put(box(a,.38*a,.26*a,blue),0,0,-.22*a);
      put(box(b,.25*a,.25*a,gold),0,0,.1*a);
      put(box(1.05*a,.9*a,.48*a,mint),0,0,-.23*a);
      for(let i=0;i<3;i++)put(tube(.145*a,0,.87*a,steel),0,0,0);
      notes.push('Ход '+r.stroke+' мм','Длины по осям шарниров');
    }else if(id==='hydraulic'){
      const d=p.bore,h=3*d;kind='piston';rpm=0;size=6*d;yaw=-1.24;tilt=.27;
      put(tube(d*.59,d/2,d*.23,steel),0,0,-h/2);
      put(tube(d*.59,p.rod/2,d*.24,steel),0,0,h/2);
      put(tube(d*.5,0,d*.28,blue),0,0,0);
      put(tube(p.rod/2,0,h,gold),0,0,h/2);
      for(const x of [-1,1])put(tube(d*.037,0,h,dark),x*d*.555,0,0);
      center[2]=d*.64;notes.push('Разрез · ход условно равен 2 × D','v = '+r.speed.toFixed(2)+' мм/с');
    }else if(id==='compression'||id==='extension'){
      kind='spring';rpm=0;tilt=1.19;yaw=0;
      const [l1,l2]=r.details[0].rows.map(row=>row[2]);
      const n=p.N+(p.dead||0);
      if(Math.min(l1,l2)<n*p.d)throw Error('Проверьте длину при нагрузке и смыкание витков.');
      size=Math.hypot(Math.max(l1,l2),p.D+p.d);
      put(spring(p.d,p.D,n,l1),0,0,0);
      const end=spring(p.d,p.D,n,l2);
      parts[0].morph=end.xyz;
      notes.push('F₁ ↔ F₂','Равномерный шаг · концы условны');
    }else throw Error('Нет объёмного представления');
    const rate=Math.max(1,...parts.map(x=>Math.abs(x.ratio)));
    function update(t){
      if(kind==='rotation'){
        for(const s of parts)s.rotation=s.angle+t*s.ratio;
      }else if(kind==='slider'){
        const x=p.radius*Math.cos(t),y=p.radius*Math.sin(t);
        const dx=Math.sqrt(Math.max(0,p.rod**2-y**2));
        Object.assign(parts[2],{x:x/2,y:y/2,rotation:t});
        Object.assign(parts[3],{x:x+dx/2,y:y/2,rotation:Math.atan2(-y,dx)});
        parts[4].x=parts[7].x=x+dx;parts[6].x=x;parts[6].y=y;
      }else if(kind==='piston'){
        const z=p.bore*(p.direction==='out'?1:-1)*((t%tau)/pi-1);
        parts[2].z=z;parts[3].z=z+p.bore*1.5;
      }else parts[0].blend=(1-Math.cos(t))/2;
    }
    const start=kind==='slider'?(p.theta??45)*rad:0;
    update(start);
    const clock=kind==='rotation'?rotationClock(id==='assembly'?r.active.meshes:[p]):null;
    return {parts,center,size,yaw,tilt,notes,update,start,kind,clock,
      speed:kind==='rotation'?Math.sign(rpm)*.72/rate:kind==='piston'?Math.min(3,pi*r.speed/p.bore):kind==='slider'&&!p.rpm?0:1.55};
  }
  const api={build,supported,rotationClock};
  if(typeof module==='object')module.exports=api;else root.SoftneerGeometry=api;
})(globalThis);
