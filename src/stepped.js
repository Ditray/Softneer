// Piecewise Euler–Bernoulli beam. Internal dimensions mm, N and N·mm.
// Two end support reactions enforce equilibrium. Intermediate reactions
// enforce compatibility by virtual work, including radial support deflections.
(function(root) {
  'use strict';
  const duty=typeof module==='object'?require('./duty'):root.SoftneerDuty;
  const {PI,hypot,abs,max,min}=Math;
  const kinds={rigid:'Жёсткая',linear:'Линейная',ball:'Степень 3/2',roller:'Степень 10/9'};
  const segment=(length,d)=>({length,d,bore:0,Ks:1,Kt:1,t:1});
  const bearing=(x,type='rigid')=>({x,type,k:100});
  function defaults(){
    return {
      E:210,G:81,T:250,rpm:1500,axial:0,Su:800,Se:300,Nref:1e6,slope:6,cycle:false,
      segments:[segment(45,35),segment(150,50),segment(45,35)],
      supports:[bearing(20,'linear'),bearing(220,'linear')],
      loads:[{x:120,fy:-3600,fz:1200}]
    };
  }
  function ensure(ok,message){if(!ok)throw Error(message);}
  function bounded(v,lo,hi,name){
    ensure(Number.isFinite(v)&&v>=lo&&v<=hi,name+' вне диапазона '+lo+' … '+hi+'.');
    return v;
  }
  function normalize(draft){
    ensure(draft&&typeof draft==='object'&&typeof draft.cycle==='boolean','Проверьте данные вала.');
    const d={cycle:draft.cycle};
    for(const [key,lo,hi] of [
      ['E',.1,10000],['G',.01,10000],['T',-1e7,1e7],['rpm',-1e5,1e5],['axial',-1e9,1e9],
      ['Su',1,1e5],['Se',.1,1e5],['Nref',1,1e15],['slope',1,30]
    ])d[key]=bounded(draft[key],lo,hi,key);
    ensure(d.Se<=d.Su,'Амплитуда на базе не должна превышать предел прочности.');
    const list=(key,lo,hi,read)=>{
      const rows=draft[key];
      ensure(Array.isArray(rows)&&rows.length>=lo&&rows.length<=hi&&rows.every(r=>r&&typeof r==='object'),
        'Число строк вне диапазона '+lo+' … '+hi+'.');
      return rows.map(read);
    };
    d.segments=list('segments',1,24,s=>{
      const d=bounded(s.d,.1,10000,'Диаметр');
      return {d,length:bounded(s.length,.1,1e5,'Длина'),bore:bounded(s.bore,0,d-.01,'Отверстие'),
        Ks:bounded(s.Ks,1,100,'Kσ'),Kt:bounded(s.Kt,1,100,'Kτ'),t:bounded(s.t,-1000,1000,'Доля момента')};
    });
    const length=d.segments.reduce((v,s)=>v+s.length,0);
    ensure(length<=1e5,'Суммарная длина вала более 100 000 мм.');
    const position=x=>min(length,bounded(x,0,length+1e-8,'Координата на валу, мм'));
    d.supports=list('supports',2,8,r=>{
      ensure(typeof r.type==='string'&&Object.hasOwn(kinds,r.type),'Проверьте тип опоры.');
      return {x:position(r.x),type:r.type,k:bounded(r.k,.001,1e7,'Секущая жёсткость')};
    });
    for(let i=1;i<d.supports.length;i++)ensure(d.supports[i].x-d.supports[i-1].x>=.09999999,
      'Расположите опоры по возрастанию x с шагом не менее 0,1 мм.');
    d.loads=list('loads',1,24,r=>({x:position(r.x),
      fy:bounded(r.fy,-1e9,1e9,'Поперечная сила Y'),fz:bounded(r.fz,-1e9,1e9,'Поперечная сила Z')}));
    return d;
  }
  function importFromShaft(raw){
    ensure(raw&&Array.isArray(raw.rows),'Сначала сохраните расчёт простого вала.');
    const read=n=>Number(String(n??'').trim().replace(',','.')||NaN);
    const loads=raw.rows.map(f=>({x:read(f.x),fy:read(f.fy),fz:read(f.fz)}));
    const a=min(0,...loads.map(f=>f.x)),b=max(read(raw.span),...loads.map(f=>f.x));
    return normalize({...defaults(),segments:[segment(b-a,read(raw.diameter))],
      supports:[bearing(-a),bearing(read(raw.span)-a)],loads:loads.map(v=>({...v,x:v.x-a})),
      T:read(raw.torque),E:read(raw.young),rpm:read(raw.rpm)});
  }
  function exportShaft(draft){
    const d=normalize(draft),[A,B]=d.supports;
    ensure(d.supports.length===2,'В ручную форму можно передать только две опоры.');
    ensure(!d.cycle&&d.rpm!==0,'Выберите отдельный режим с ненулевой частотой вращения.');
    return {span:B.x-A.x,diameter:min(...d.segments.map(s=>s.d)),young:d.E,
      torque:max(...d.segments.map(s=>abs(s.t*d.T))),rpm:abs(d.rpm),
      rows:d.loads.map(s=>({...s,x:s.x-A.x}))};
  }

  function sections(d){
    let x=0;
    return d.segments.map((v,id)=>{
      const from=x;
      x+=v.length;
      const I=PI*(v.d**4-v.bore**4)/64;
      return {...v,id,from,to:x,I,EI:d.E*1000*I,GJ:2*d.G*1000*I,area:PI*(v.d**2-v.bore**2)/4};
    });
  }
  // Bearing force law F = 1000*(k*|u|)^p. k is secant stiffness
  // in N/µm at 1 kN. Tangent regularization affects only the Jacobian.
  function compliance(v,y,z){
    if(v.type==='rigid')return {y:0,z:0,H:[[0,0],[0,0]]};
    const b={linear:1,ball:2/3,roller:.9}[v.type],r=hypot(y,z);
    const distance=(r/1000)**b/v.k;
    const c=(max(1e-7,r)/1000)**(b-1)/(1000*v.k);
    const unit=r?[y/r,z/r]:[0,0];
    return {y:distance*unit[0],z:distance*unit[1],
      H:unit.map((u,i)=>unit.map((w,j)=>c*(Number(i===j)+(b-1)*u*w)))};
  }
  function linear(A,b){
    for(let j=0;j<A.length;j++){
      let row=j;
      for(let i=j+1;i<A.length;i++)if(abs(A[i][j])>abs(A[row][j]))row=i;
      [A[j],A[row]]=[A[row],A[j]];
      [b[j],b[row]]=[b[row],b[j]];
      ensure(abs(A[j][j])>1e-25,'Вырожденная система податливости. Проверьте геометрию.');
      for(let i=j+1;i<A.length;i++){
        const f=A[i][j]/A[j][j];
        for(let k=j+1;k<A.length;k++)A[i][k]-=f*A[j][k];
        b[i]-=f*b[j];
      }
    }
    for(let i=A.length-1;i>=0;i--){
      for(let j=i+1;j<A.length;j++)b[i]-=A[i][j]*b[j];
      b[i]/=A[i][i];
    }
    return b;
  }
  const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
  const array=(n,fn)=>Array.from({length:n},(_,i)=>fn(i));
  const plane=['fy','fz'];
  function reactions(d,intervals){
    const S=d.supports,A=S[0].x,B=S.at(-1).x,n=S.length-2;
    const t=x=>(x-A)/(B-A);
    // Columns of H are unit redundant forces plus balancing end reactions.
    const H=S.map((s,i)=>array(n,j=>i===0?t(S[j+1].x)-1:i===n+1?-t(S[j+1].x):Number(i===j+1)));
    const R=S.map((s,i)=>plane.map(k=>d.loads.reduce((v,l)=>
      v+l[k]*(i===0?t(l.x)-1:i===n+1?-t(l.x):0),0)));
    const C=array(n,()=>array(n,()=>0)),free=array(n,()=>[0,0]);
    const influence=x=>array(n,j=>S.reduce((a,s,i)=>a+H[i][j]*max(0,x-s.x),0));
    const bending=x=>plane.map((k,j)=>S.reduce((a,s,i)=>a+R[i][j]*max(0,x-s.x),0)+
      d.loads.reduce((a,l)=>a+l[k]*max(0,x-l.x),0));
    if(n)for(const {x,end,part} of intervals){
      const a=influence(x),b=influence(end),y=bending(x),z=bending(end);
      // Exact integral of products of linear functions over this interval.
      for(let i=0;i<n;i++){
        const u=(2*a[i]+b[i])*(end-x)/(6*part.EI),v=(a[i]+2*b[i])*(end-x)/(6*part.EI);
        for(let j=0;j<n;j++)C[i][j]+=u*a[j]+v*b[j];
        for(let j=0;j<2;j++)free[i][j]+=u*y[j]+v*z[j];
      }
    }
    function evaluate(q){
      const forces=R.map((r,s)=>r.map((v,k)=>v+H[s].reduce((a,h,j)=>a+h*q[2*j+k],0)));
      const c=forces.map((r,s)=>compliance(S[s],...r));
      const residual=free.flatMap((f,i)=>f.map((v,k)=>v+C[i].reduce((a,h,j)=>a+h*q[2*j+k],0)+
        H.reduce((a,h,s)=>a+h[i]*(k?c[s].z:c[s].y),0)));
      return {q,forces,c,residual,error:hypot(...residual)};
    }
    let step=evaluate(array(2*n,()=>0)),iterations=0;
    while(step.error>1e-9){
      ensure(++iterations<=70,'Расчёт опор не сошёлся. Проверьте жёсткости и положения опор.');
      const J=array(2*n,i=>array(2*n,j=>{
        const a=i>>1,b=j>>1;
        return H.reduce((acc,h,s)=>acc+h[a]*h[b]*step.c[s].H[i%2][j%2],i%2===j%2?C[a][b]:0);
      }));
      const dir=linear(J,step.residual.slice());
      let next;
      for(let f=1;f>1e-9;f/=2){
        next=evaluate(step.q.map((v,i)=>v-f*dir[i]));
        if(next.error<step.error)break;
      }
      ensure(next.error<step.error,'Не удалось уменьшить невязку прогибов.');
      step=next;
    }
    ensure(Number.isFinite(step.error),'Невязка опор не определена.');
    return {iterations,error:step.error,supports:S.map((s,i)=>{
      const [fy,fz]=step.forces[i];
      return {...s,fy,fz,force:hypot(fy,fz),dy:-step.c[i].y,dz:-step.c[i].z};
    })};
  }

  function single(d){
    const parts=sections(d);
    const points=[...new Set([0,...parts.map(s=>s.to),...d.supports.map(s=>s.x),...d.loads.map(l=>l.x)])].sort((a,b)=>a-b);
    const intervals=points.slice(1).map((end,i)=>({x:points[i],end,part:parts.find(s=>s.to>=end)}));
    const r=reactions(d,intervals);
    const loads=[...r.supports,...d.loads];
    const moment=(x,k)=>loads.reduce((s,f)=>s+f[k]*max(0,x-f.x),0);
    const curve=[];
    let twist=0;
    for(const {x,end,part} of intervals){
      const h=end-x;
      const n=Math.max(2,Math.ceil(180*h/points.at(-1)));
      const base=curve.at(-1)||{dy:0,dz:0,slopeY:0,slopeZ:0};
      const law=plane.map(k=>[moment(x,k),(moment(end,k)-moment(x,k))/h]);
      const torsion=d.T*part.t*1000;
      for(let j=0;j<=n;j++){
        const w=j*h/n;
        const p={x:j===n?end:x+w,id:part.id,twist:twist+torsion*w/part.GJ};
        // Integrate the linear bending moment twice, add rigid modes below.
        for(const [i,s] of ['y','z'].entries()){
          const [a,b]=law[i],k=i?'slopeZ':'slopeY';
          p['m'+s]=a+b*w;
          p[k]=base[k]+(a+b*w/2)*w/part.EI;
          p['d'+s]=base['d'+s]+base[k]*w+(a/2+b*w/6)*w*w/part.EI;
        }
        p.moment=hypot(p.my,p.mz);
        const bend=p.moment*part.d/(2*part.I)*part.Ks;
        const mean=hypot(d.axial/part.area*part.Ks,Math.sqrt(3)*torsion*part.d/(4*part.I)*part.Kt);
        p.stress=hypot(bend+abs(d.axial/part.area*part.Ks),Math.sqrt(3)*torsion*part.d/(4*part.I)*part.Kt);
        p.overload=mean>=d.Su||p.stress>=d.Su;
        p.damage=p.overload?null:60*abs(d.rpm)/d.Nref*(bend/(1-mean/d.Su)/d.Se)**d.slope;
        curve.push(p);
      }
      twist=curve.at(-1).twist;
    }
    const a=r.supports[0],b=r.supports.at(-1),at=x=>curve.find(p=>p.x===x);
    for(const [key,slope] of [['dy','slopeY'],['dz','slopeZ']]){
      const intercept=a[key]-at(a.x)[key],gradient=(b[key]-at(b.x)[key]-intercept)/(b.x-a.x);
      for(const p of curve){p[key]+=intercept+gradient*(p.x-a.x);p[slope]+=gradient;}
    }
    for(const s of r.supports){
      const {slopeY,slopeZ,dy,dz}=at(s.x);
      ensure(hypot(s.dy-dy,s.dz-dz)<1e-6,'Проверьте совместность перемещений опор.');
      Object.assign(s,{slopeY,slopeZ});
    }
    const deflection=max(...curve.map(p=>hypot(p.dy,p.dz)));
    const stress=max(...curve.map(p=>p.stress));
    return {...r,parts,curve,deflection,stress,twist};
  }
  function solve(raw=defaults(),rows){
    const d=normalize(raw);
    let modes=[{percent:100,rpm:d.rpm,torque:d.T}];
    if(d.cycle){
      ensure(d.T!==0,'Для масштаба сил задайте ненулевой базовый момент.');
      modes=duty.normalize(rows).filter(r=>r.percent>0);
      ensure(new Set(modes.map(r=>r.mode)).size===1,'Расчёт вала требует одного пути передачи момента.');
    }
    let peak,damage,overload=false;
    const cases=modes.map((m,i)=>{
      const scale=d.cycle?m.torque/d.T:1;
      const r=single({...d,T:m.torque,rpm:m.rpm,axial:d.axial*scale,
        loads:d.loads.map(l=>({x:l.x,fy:l.fy*scale,fz:l.fz*scale}))});
      if(!peak||r.stress>peak.stress)peak={...r,index:i};
      damage??=Array(r.curve.length).fill(0);
      r.curve.forEach((v,j)=>{if(v.overload)overload=true;else damage[j]+=v.damage*m.percent/100;});
      return {...m,stress:r.stress,deflection:r.deflection,supports:r.supports};
    });
    const worst=max(...damage),critical=peak.curve[damage.indexOf(worst)];
    return {...peak,cases,overload,life:overload||!worst?null:1/worst,critical:critical.x};
  }

  function mount(host,{read,write,getCycle,apply,download,announce,tools,project}){
    const {num:f,table,metrics}=root.SoftneerEngineering;
    const grids={
      segments:['Участки от левого торца, мм',{length:'L',d:'Ø',bore:'Ø вн.',Ks:'Kσ',Kt:'Kτ',t:'Tᵢ/T'},()=>segment(30,40)],
      supports:['Опоры · k при 1 кН',{x:'x, мм',type:'Закон',k:'Н/мкм'},()=>bearing(0,'ball')],
      loads:['Сосредоточенные силы',{x:'x, мм',fy:'Y, Н',fz:'Z, Н'},()=>({x:0,fy:-1000,fz:0})]
    };
    const fields={T:'Момент, Н·м',rpm:'об/мин',axial:'Осевая, Н',E:'E, ГПа',G:'G, ГПа',Su:'σв, МПа',Se:'Амплитуда, МПа',Nref:'База, циклов',slope:'Наклон кривой'};
    let d,last;
    function draw(p,r){
      const X=x=>20+600*x/r.parts.at(-1).to;
      const scale=42/max(...r.parts.map(a=>a.d));
      const rect=(a,h,c)=>'<rect x="'+X(a.from)+'" width="'+(X(a.to)-X(a.from))+'" y="'+(62-h/2)+'" height="'+h+'" fill="'+c+'" stroke="#45606c" />';
      const path=(key,color)=>'<polyline stroke="'+color+'" stroke-width="2" fill="none" points="'+r.curve.map(v=>X(v.x)+','+(170-v[key]*45/(r.deflection||1))).join(' ')+'"/>';
      return '<svg viewBox="0 0 640 230" role="img" aria-label="Участки вала, опоры и прогибы по Y и Z">'+
        r.parts.map(a=>rect(a,a.d*scale,'#cbdadd')+(a.bore?rect(a,a.bore*scale,'white'):'')).join('')+
        r.supports.map((s,i)=>'<path fill="#006962" d="M'+X(s.x)+' 85l-9 13h18Z"/><text x="'+X(s.x)+'" y="115" text-anchor="middle">'+(i+1)+'</text>').join('')+
        p.loads.map(l=>'<path stroke="#b65c17" fill="none" stroke-width="2" d="M'+X(l.x)+' 9v28m-5 -7l5 7 5 -7"><title>Y '+l.fy+' Н · Z '+l.fz+' Н</title></path>').join('')+
        '<path stroke="#9ab3bb" d="M20 170h600"/>'+path('dy','#00796d')+path('dz','#be641b')+'</svg>';
    }
    function compute(){
      const el=host.querySelector('.eng-result');
      last=null;
      try{
        const p=normalize(d),r=solve(p,p.cycle?getCycle():null);
        el.innerHTML=metrics([['Прогиб, мкм',f(1000*r.deflection)],['σ экв., МПа',f(r.stress,1)],['Закрутка, °',f(r.twist*180/PI)],['Ресурс, ч',r.overload?'Перегрузка':f(r.life,0)]])+
          '<h2>Положение сил и упругая линия · режим '+(r.index+1)+'</h2>'+draw(p,r)+
          '<small>Зелёный · Y Охра · Z Метки сверху · точки приложения сил</small>'+
          table(['№','x, мм','Y, Н','Z, Н','R, Н','φY, мрад','φZ, мрад'],r.supports.map((s,i)=>[i+1,s.x,f(s.fy,1),f(s.fz,1),f(s.force,1),f(s.slopeY*1e3),f(s.slopeZ*1e3)]))+
          '<p>Итераций опор '+r.iterations+' · невязка '+r.error.toExponential(1)+' мм'+(r.life?' · максимум повреждения при x = '+f(r.critical)+' мм':'')+'</p>'+
          table(['Время, %','Н·м','об/мин','σ, МПа','f, мкм'],r.cases.map(v=>[v.percent,v.torque,v.rpm,f(v.stress),f(v.deflection*1000)]));
        write('stepped',p);last={input:p,result:r};
      }catch(e){el.textContent=e.message;}
      el.classList.toggle('dc-error',!last);
    }
    const input=(key,v)=>key==='type'?'<select data-key="type">'+Object.entries(kinds).map(([k,t])=>'<option value="'+k+'" '+(v===k?'selected':'')+'>'+t+'</option>').join('')+'</select>':
      '<input data-key="'+key+'" aria-label="'+key+'" inputmode="decimal" value="'+(Number.isFinite(v)?v:'')+'">';
    const button=(key,t)=>'<button type="button" class="button" data-st="'+key+'">'+t+'</button>';
    function render(){
      host.innerHTML='<div class="eng-grid st-grid"><div class="panel eng-form">'+
        Object.entries(grids).map(([key,[title,cols]])=>'<div data-group="'+key+'"><h2>'+title+button('add','+ Строка')+'</h2>'+
          table([...Object.values(cols),''],d[key].map(v=>[...Object.keys(cols).map(k=>input(k,v[k])),button('remove','×')]))+'</div>').join('')+
        '<fieldset><legend>Базовый режим и материал</legend>'+Object.entries(fields).map(([k,t])=>'<label>'+t+input(k,d[k])+'</label>').join('')+'</fieldset>'+
        '<label><input id="st-cycle" type="checkbox" '+(d.cycle?'checked':'')+'> Общий цикл · силы ∝ T/Tбаз</label></div>'+
        '<div class="panel eng-out"><div class="eng-tools">'+button('import','Из простого вала')+button('apply','В сплошной вал по Øмин')+button('reset','Пример')+button('json','Расчёт JSON')+'</div>'+
        '<div class="eng-result" role="status"></div><details><summary>Методика и ограничения</summary>Малые перемещения балки Эйлера — Бернулли. Опоры по возрастанию x. Степенной закон определён при 1 кН. Kσ, Kτ задают концентрацию напряжений. Вращающийся изгиб, среднее кручение и осевое усилие, поправка Гудмана. Усталость оценивается по степенной кривой. Цикл масштабирует все силы по моменту, строки Fᵣ и Fₐ опор игнорируются. При передаче в сплошной вал теряются ступени, отверстия и податливости.</details></div></div>';
      compute();
    }
    const locate=e=>[e.closest('[data-group]')?.dataset.group,e.closest('tr')?.sectionRowIndex];
    host.oninput=e=>{
      const t=e.target,[group,i]=locate(t),k=t.dataset.key;
      if(t.id==='st-cycle')d.cycle=t.checked;
      else if(k)(group?d[group][i]:d)[k]=k==='type'?t.value:Number(t.value.trim().replace(',','.')||NaN);
      compute();
    };
    host.onclick=e=>{
      const b=e.target.closest('[data-st]');if(!b)return;
      const [group,i]=locate(b);
      try{
        switch(b.dataset.st){
          case 'add':ensure(d[group].length<(group==='supports'?8:24),'Достигнут предел строк.');d[group].push(grids[group][2]());break;
          case 'remove':d[group].splice(i,1);break;
          case 'reset':d=defaults();break;
          case 'import':d=importFromShaft(project.parseDraft(tools.shaft,{...project.defaultInput(tools.shaft),...read('shaft')},'shaft'));break;
          case 'apply':apply(exportShaft(d));return;
          case 'json':ensure(last,'Исправьте ввод.');download(JSON.stringify(last,null,2),'shaft.json','application/json');return;
        }
        render();
      }catch(err){announce(err.message);}
    };
    try{d=normalize(read('stepped')??defaults());}catch(e){announce(e.message);d=defaults();}
    render();
    return {destroy(){host.onclick=null;host.oninput=null;}};
  }
  const api={defaults,normalize,solve,importFromShaft,exportShaft,mount};
  if(typeof module==='object')module.exports=api;else root.SoftneerStepped=api;
})(globalThis);
