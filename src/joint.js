(function (root) {
  'use strict';
  const create = typeof module === 'object' ? require('./models') : root.SoftneerModels;
  const { add, rows, result, grid, tools, check, positive, exceeds, joint } = create();
  const dot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const sum = (a,b,k=1) => a.map((v,i) => v+k*b[i]);
  const norm = a => Math.max(...a.map(Math.abs));
  const clamp = (x,lo,hi) => Math.max(lo,Math.min(x,hi));
  const fmt = (v, digits=2) => v.toLocaleString('ru-RU', { maximumFractionDigits: digits });

  // Symmetric 3x3 matrix stored as [00,01,02,11,12,22]. Coordinates are
  // normalised by the flange half-sizes. All three residuals are in kN.
  function times([a,b,c,d,e,f], [z,x,y]) {
    return [a*z+b*x+c*y, b*z+d*x+e*y, c*z+e*x+f*y];
  }

  function solve([a,b,c,d,e,f], [v,w,t]) {
    const tol = Math.max(a,d,f)*1e-13;
    check(a>tol, 'Нулевая жёсткость соединения. Проверьте геометрию.');
    const dd=d-b*b/a, ee=e-b*c/a;
    const ff=f-c*c/a-ee*ee/dd;
    check(dd>tol && ff>tol, 'Матрица жёсткости вырождена. Разнесите болты по двум осям и проверьте нагрузки.');
    const y=(t-v*c/a-ee*(w-v*b/a)/dd)/ff;
    const x=(w-v*b/a-ee*y)/dd;
    return [(v-b*x-c*y)/a,x,y];
  }

  // Clip the rectangle by u(x,y) <= 0. Integrate the six monomials exactly
  // on the polygon, using its oriented edges. No pressure sampling grid.
  function rectangle(a,b,q) {
    const corners = [[-1,-1],[1,-1],[1,1],[-1,1]];
    const clip = [];
    for (let i=0;i<4;i++) {
      const [x,y]=corners[i], [u,v]=corners[(i+1)%4];
      const p=dot(q,[1,x,y]), r=dot(q,[1,u,v]);
      if (p<=0) clip.push([x,y]);
      if ((p<0 && r>0) || (p>0 && r<0)) {
        const s=p/(p-r);
        clip.push([x+s*(u-x),y+s*(v-y)]);
      }
    }
    const g=[0,0,0,0,0,0];
    for (let i=0;i<clip.length;i++) {
      const [x,y]=clip[i], [u,v]=clip[(i+1)%clip.length];
      const c=(x*v-u*y)*a*b;
      g[0]+=c/2;
      g[1]+=c*(x+u)/6;
      g[2]+=c*(y+v)/6;
      g[3]+=c*(x*x+x*u+u*u)/12;
      g[4]+=c*(2*x*y+x*v+u*y+2*u*v)/24;
      g[5]+=c*(y*y+y*v+v*v)/12;
    }
    return g;
  }

  // A disk cut by a half plane. Local unit-disk integrals use an axis along
  // the displacement gradient, then rotate and translate back to the plate.
  function disk(a,b,q,cx,cy,r) {
    const x=cx/a, y=cy/b, dx=q[1]/a, dy=q[2]/b, grad=Math.hypot(dx,dy);
    const mid=dot(q,[1,x,y]);
    if (mid>r*grad) return [0,0,0,0,0,0];
    const nx=grad?dx/grad:1, ny=grad?dy/grad:0;
    const t=grad?clamp(-mid/(r*grad),-1,1):1;
    const s=Math.sqrt(1-t*t), angle=Math.acos(-t);
    const area=r*r*(angle+t*s);
    const p=-2*r**3*s**3/3;
    const xx=r**4*(angle-t*s*(1-2*t*t))/4;
    const yy=r**4*(angle/4+t*s*(5-2*t*t)/12);
    const mx=nx*p/a, my=ny*p/b;
    return [
      area, x*area+mx, y*area+my,
      x*x*area+2*x*mx+(nx*nx*xx+ny*ny*yy)/(a*a),
      x*y*area+x*my+y*mx+nx*ny*(xx-yy)/(a*b),
      y*y*area+2*y*my+(ny*ny*xx+nx*nx*yy)/(b*b)
    ];
  }

  function geometry(p) {
    const {w,h,bore,hole,E,length,limit,k,load,shape}=p;
    positive(w,h,hole,E,length,limit,k);
    check(load>=0 && load<=200, 'Доля нагрузки должна быть от 0 до 200 %.');
    const a=w/2, b=shape==='round'?a:h/2;
    check(bore>=0 && bore<2*Math.min(a,b), 'Центральный вырез должен лежать внутри контура.');
    const r=hole/2, bolts=[];
    let preload=[0,0,0], arrangement=[0,0,0,0,0,0];
    for (const {x,y,f,area} of p.rows) {
      const name='Болт '+(bolts.length+1)+'. ';
      const margin=shape==='round'?a-Math.hypot(x,y):Math.min(a-Math.abs(x),b-Math.abs(y));
      check(margin>r,name+'Отверстие выходит за границу стыка или касается края.');
      check(bore===0 || Math.hypot(x,y)>r+bore/2,name+'Отверстие пересекает центральный вырез.');
      check(f>0 && area>0 && area<Math.PI*r*r,name+'Задайте положительную затяжку и площадь резьбы меньше площади отверстия.');
      for (const other of bolts) {
        check(Math.hypot(x-other.x,y-other.y)>hole,name+'Пересечение отверстий с болтом '+(other.index+1)+'.');
      }
      const basis=[1,x/a,y/b];
      const gram=[1,x/a,y/b,(x/a)**2,x*y/(a*b),(y/b)**2];
      preload=sum(preload,basis,f);
      arrangement=sum(arrangement,gram);
      bolts.push({index:bolts.length,x,y,f,area,basis,gram,kb:E*area/length});
    }
    solve(arrangement,[0,0,0]); // Reject collinear layouts even before lift-off.
    function moments(q) {
      let g=shape==='round'?disk(a,b,q,0,0,a):rectangle(a,b,q);
      if (bore>0) g=sum(g,disk(a,b,q,0,0,bore/2),-1);
      for (const pt of bolts) g=sum(g,disk(a,b,q,pt.x,pt.y,r),-1);
      return g;
    }
    const full=moments([-1,0,0]);
    const span=q => shape==='round'?Math.hypot(q[1],q[2]):Math.abs(q[1])+Math.abs(q[2]);
    return {a,b,bolts,preload,moments,full,span,foundation:k/1000};
  }

  // Rigid upper flange with displacement u = q0 + q1*x/a + q2*y/b.
  // First establish the prescribed bolt preload; lock the bolt lengths only
  // after balancing that preload against the unilateral elastic foundation.
  function equilibrium(g, initial, target, loaded) {
    const {bolts,preload,foundation,moments}=g;
    const tolerance=Math.max(1,preload[0],norm(target))*1e-10;
    function evaluate(q) {
      const areaMoments=moments(q);
      let tangent=areaMoments.map(x=>foundation*x);
      const pressure=times(tangent,q).map(x=>-x);
      let residual=sum(sum(loaded?[0,0,0]:preload,pressure,-1),target,-1);
      let energy=-dot(q,pressure)/2-dot(q,target)+(loaded?0:dot(q,preload));
      if (loaded) {
        const delta=sum(q,initial,-1);
        for (const bolt of bolts) {
          const force=bolt.f+bolt.kb*dot(bolt.basis,delta);
          if (force<=0) continue;
          residual=sum(residual,bolt.basis,force);
          tangent=sum(tangent,bolt.gram,bolt.kb);
          energy+=force*force/(2*bolt.kb);
        }
      }
      return {q,pressure,area:areaMoments[0],residual,tangent,energy};
    }
    let state=evaluate(initial);
    for (let iteration=0;iteration<60;iteration++) {
      if (norm(state.residual)<=tolerance) return {...state,iteration};
      const step=solve(state.tangent,state.residual);
      const descent=dot(state.residual,step);
      let next;
      for (let factor=1;factor>=2**-20;factor/=2) {
        next=evaluate(sum(state.q,step,-factor));
        if (next.energy<=state.energy-1e-4*factor*descent || norm(next.residual)<tolerance) break;
        next=null;
      }
      check(next, 'Невозможно уменьшить невязку. Проверьте единицы, жёсткости и расположение болтов.');
      state=next;
    }
    throw new RangeError('Не достигнуто равновесие. Проверьте жёсткость и геометрию соединения.');
  }

  // In the fully closed phase the exact tangent is constant. The first
  // event is either edge lift-off or complete unloading of a bolt.
  function firstEvent(g,initial,nominal) {
    if (initial[0]+g.span(initial)>=-1e-12) return {type:'Край без сжатия при затяжке',factor:0};
    let k=g.full.map(v=>v*g.foundation);
    for (const bolt of g.bolts) k=sum(k,bolt.gram,bolt.kb);
    const dq=solve(k,nominal);
    let factor=Infinity, type='Без смены контакта';
    for (const bolt of g.bolts) {
      const rate=bolt.kb*dot(bolt.basis,dq);
      if (rate<0 && -bolt.f/rate<factor) {
        factor=-bolt.f/rate;
        type='Разгрузка болта '+(bolt.index+1);
      }
    }
    if (dq[0]+g.span(dq)>0) {
      const gap=t => {
        const q=sum(initial,dq,t);
        return q[0]+g.span(q);
      };
      // Maximum edge displacement is convex in load, so its first zero
      // between the negative initial value and a positive bound is unique.
      let lo=0, hi=(g.span(initial)-initial[0])/(dq[0]+g.span(dq));
      for (let i=0;i<58;i++) {
        const mid=(lo+hi)/2;
        if (gap(mid)>0) hi=mid; else lo=mid;
      }
      if (hi<=factor) { factor=hi; type='Раскрытие на краю'; }
    }
    return {type,factor:Number.isFinite(factor)?factor:null};
  }

  function calculate(p) {
    const g=geometry(p);
    const {a,b,bolts,preload,foundation,span,full}=g;
    const nominal=[p.F,(p.F*p.ex-p.My)/a,(p.F*p.ey+p.Mx)/b];
    const target=nominal.map(x=>x*p.load/100);
    const pre=equilibrium(g,[-preload[0]/(foundation*full[0]),0,0],[0,0,0],false);
    const state=equilibrium(g,pre.q,target,true);
    const delta=sum(state.q,pre.q,-1);
    const fasteners=bolts.map(({x,y,f,area,basis,kb,index})=>{
      const travel=dot(basis,delta);
      const force=Math.max(0,f+kb*travel);
      return {id:index+1,x,y,preload:f,area,kb,travel,force,stress:1000*force/area};
    });
    const peak=Math.max(...fasteners.map(pt=>pt.stress));
    const maxStress=Math.max(peak,...fasteners.map(pt=>1000*pt.preload/pt.area));
    const maxForce=Math.max(...fasteners.map(pt=>pt.force));
    // At exact lift-off, guard against a spurious 1e-18 mm positive gap
    // (or a trace pressure) caused by cancellation in the linear solve.
    const epsU=64*Number.EPSILON*Math.max(norm(pre.q),norm(state.q));
    const open=state.q[0]+span(state.q), closed=span(state.q)-state.q[0];
    const gap=open>epsU?open:0;
    const pMax=closed>epsU?p.k*closed:0;
    const contact=pMax===0?0:100*clamp(state.area/full[0],0,1);
    const event=firstEvent(g,pre.q,nominal);
    const warnings=[];
    if (pre.q[0]+span(pre.q)>1e-10) warnings.push('Часть стыка открыта ещё при затяжке. Проверьте распределение усилий.');
    if (gap>1e-10) warnings.push(contact===0?'Контакт полностью потерян.':'Обнаружено частичное раскрытие стыка.');
    if (fasteners.some(pt=>pt.force<1e-9)) warnings.push('Есть болты без натяжения.');
    if (exceeds(maxStress,p.limit)) warnings.push('Во время затяжки или нагружения превышено допускаемое осевое напряжение болта.');
    if (Math.hypot(state.q[1]/a,state.q[2]/b)>0.01) warnings.push('Наклон превышает 0,01 рад. Проверьте гипотезу малых поворотов.');
    const vectors=[['Сумма сил, кН',0,1],['Момент Mx, Н·м',2,b],['Момент My, Н·м',1,-a]];
    const data=result([
      ['Контакт',contact,'%'],['Макс. зазор',gap*1000,'мкм'],['Натяжение до',maxForce,'кН'],['Макс. σ болта',peak,'МПа',1]
    ],[
      grid(['Болт','x, мм','y, мм','Затяжка, кН','Сила, кН','ΔF, кН','Δu, мкм','σ, МПа','σ / [σ], %'],
        fasteners.map(pt=>[pt.id,pt.x,pt.y,pt.preload,pt.force,pt.force-pt.preload,pt.travel*1000,pt.stress,100*pt.stress/p.limit]),
        'Усилия после нагружения'),
      grid(['Величина','Значение'],[
        ['Площадь стыка за вычетом отверстий, мм²',full[0]],
        ['Сумма затяжек, кН',preload[0]],
        ['Макс. зазор после затяжки, мкм',1000*Math.max(0,pre.q[0]+span(pre.q))],
        ['Сжатая площадь, мм²',full[0]*contact/100],
        ['Макс. контактное давление, МПа',pMax],
        ['Реакция сжатия, кН',state.pressure[0]],
        ['Перемещение центра от затяжки, мкм',1000*delta[0]],
        ['Поворот относительно X от затяжки, мрад',1000*delta[2]/b],
        ['Поворот относительно Y от затяжки, мрад',-1000*delta[1]/a],
        ['Первое изменение состояния',event.type],
        ['Доля номинальной нагрузки при первом изменении, %',event.factor===null?'—':event.factor*100]
      ],'Состояние контакта'),
      grid(['Величина','Внешняя','Болты','Контакт','Невязка'],vectors.map(([name,j,m])=>
        [name,target[j]*m,-fasteners.reduce((v,pt,i)=>v+pt.force*bolts[i].basis[j],0)*m,state.pressure[j]*m,-state.residual[j]*m]),
        'Равновесие верхнего фланца относительно центра стыка')
    ],null,warnings);
    return {...data,fasteners,contact,gap,pMax,initial:pre.q,q:state.q,residual:state.residual,
      contactForce:state.pressure[0],contactArea:full[0]*contact/100,event,iterations:[pre.iteration,state.iteration]};
  }

  const schema=rows([
    ['x','x, мм',45],['y','y, мм',0],['f','F₀, кН',24],['area','Aₛ, мм²',84.3]
  ],[[-85,55,24,84.3],[0,55,24,84.3],[85,55,24,84.3],[85,-55,24,84.3],[0,-55,24,84.3],[-85,-55,24,84.3]],3,32);
  schema.names=Array.from({length:schema.max},(_,i)=>String(i+1));
  add('joint','Раскрытие болтового стыка',joint,
    'Перетащите болт или точку приложения силы F. Двойной щелчок по свободному месту добавит болт с параметрами первого.',
    [
      ['shape','Контур', 'plate','',[['plate','Прямоугольник'],['round','Круглый фланец']]],
      ['bore','Ø выреза в центре',36,'мм'],
      ['w','Ширина или наружный Ø',220,'мм'],['h','Высота прямоугольника',150,'мм'],
      ['hole','Ø отверстий под болты',13,'мм'],['k','Жёсткость слоя k',3000,'Н/мм³'],
      ['E','Модуль E болтов',210,'ГПа'],['length','Эффективная длина',50,'мм'],
      ['limit','Допускаемое σ болта',520,'МПа'],['load','Доля нагрузки',100,'%'],
      ['F','Сила Fz на отрыв',50,'кН'],
      ['Mx','Пара Mx',1250,'Н·м'],['My','Пара My',-1800,'Н·м'],
      ['ex','Координата x силы',36,'мм'],['ey','Координата y силы',16,'мм']
    ],
    'Жёсткий фланец на одностороннем упругом слое. u = q₀ + q₁x/a + q₂y/b. Давление p = k·max(0, −u), зазор = max(0, u). Сначала уравновешиваются заданные затяжки, затем Fᵢ = max(0, F₀ᵢ + EAₛᵢΔuᵢ/L). Силы и моменты решаются методом Ньютона с точным интегрированием сжатой области без отверстий. Первое изменение состояния рассчитано для пропорционального роста всех внешних нагрузок от нуля.',
    'Координаты от центра. X вправо, Y вверх, +Z на отрыв. Моменты от F учитываются дополнительно как +F·y и −F·x. Доля 0–200 % применяется к F и парам. В таблице F₀ — осевая затяжка, Aₛ — расчётное сечение резьбы. Жёсткость слоя задаётся на единицу площади. Это статическая оценка при малых поворотах. Изгиб фланца, сдвиг, трение, пластичность, герметичность и усталость не проверяются.',
    'Контакт и раскрытие',calculate,{
      icon:'layers',rows:schema,studio,layout,
      sources:[
        ['NASA TM 106943 · затяжка и раскрытие','https://ntrs.nasa.gov/citations/19960012183'],
        ['Ansys Mechanical · нелинейный контакт','https://ansyshelp.ansys.com/public/Views/Secured/corp/v261/en/mech_obj/ds_Contact_Region_o_r.html']
      ]
    });
  tools.joint.fields.find(field=>field.key==='F').wide=true;

  // Layout generation changes coordinates, retaining the per-bolt values
  // for all existing rows. New bolts take their values from the first row.
  function layout(p,count,circular) {
    check(Number.isInteger(count) && count>=schema.min && count<=schema.max,'Раскладка допускает от 3 до 32 болтов.');
    const a=p.w/2, b=p.shape==='round'?a:p.h/2;
    const inset=Math.min(1.6*p.hole,Math.min(a,b)*0.3);
    const radius=Math.max(Math.min(a,b)-inset,(Math.min(a,b)+p.bore/2)/2,
      circular?(p.hole+.15)/(2*Math.sin(Math.PI/count)):0);
    let hx=a-inset, hy=b-inset;
    if (p.shape==='round') hx=hy=radius/Math.SQRT2;
    const half=Math.floor(count/2), nx=clamp(Math.round(half*hx/(hx+hy)),1,half-1);
    const ny=half-nx, top=nx+count%2;
    function frame(i) {
      if (count===3) return [[0,hy],[hx,-hy],[-hx,-hy]][i];
      if (i<top) return [hx*(2*i/top-1),hy];
      if (i<top+ny) return [hx,hy*(1-2*(i-top)/ny)];
      if (i<top+ny+nx) return [hx*(1-2*(i-top-ny)/nx),-hy];
      return [-hx,hy*(1-2*(count-i)/ny)];
    }
    const points=Array.from({length:count},(_,i)=>{
      const source=p.rows[i] || p.rows[0];
      const phi=2*Math.PI*i/count;
      const [x,y]=circular?[radius*Math.sin(phi),radius*Math.cos(phi)]:frame(i);
      return {x:Math.round(x*10)/10,y:Math.round(y*10)/10,f:source.f,area:source.area};
    });
    geometry({...p,rows:points});
    return points;
  }

  function studio(host, api) {
    host.innerHTML = `
      <div class="joint-tools">
        <button type="button" class="button" data-joint="pressure" aria-pressed="true">Давление</button>
        <button type="button" class="button" data-joint="gap" aria-pressed="false">Зазор</button>
        <output data-joint="contact"></output>
      </div>
      <canvas class="joint-map" id="plot" tabindex="0" role="img"
        aria-label="Схема стыка. Выбор точки клавишами Page Up и Page Down. Стрелки сдвигают выбранную точку на 1 мм, с Shift на 0,1 мм."></canvas>
      <div class="joint-tools">
        <button type="button" class="button" data-joint="play">Пуск</button>
        <input type="range" min="0" max="200" step="1" data-joint="slider" aria-label="Доля внешней нагрузки, %">
        <output data-joint="load"></output>
        <button type="button" class="button" data-joint="nominal">100 %</button>
      </div>
      <div class="joint-tools"><button type="button" class="button" data-joint="event"></button></div>
      <div class="joint-tools">
        <label>Болты <select class="button" aria-label="Число болтов для новой схемы" data-joint="count"></select></label>
        <button type="button" class="button" data-joint="ring">По кругу</button>
        <button type="button" class="button" data-joint="frame">По рамке</button>
        <button type="button" class="button" data-joint="undo" disabled>Отменить</button>
      </div>
      <div class="joint-tools"><output data-joint="status" role="status"></output></div>`;
    const el = key => host.querySelector('[data-joint="'+key+'"]');
    const canvas=host.querySelector('canvas'), ctx=canvas.getContext('2d');
    const count=el('count'), slider=el('slider'), play=el('play'), status=el('status');
    for (let i=schema.min;i<=schema.max;i++) count.add(new Option(String(i),String(i)));
    let input, solution, selected=0, gapMode=false, lastCount=0, timer=null;
    let drag=null, layoutData=null, previous=null, changeFromTimer=false;

    function display() {
      const w=canvas.clientWidth, h=canvas.clientHeight;
      if (!w || !h) return;
      const ratio=Math.min(3,window.devicePixelRatio || 1);
      if (canvas.width!==Math.round(w*ratio) || canvas.height!==Math.round(h*ratio)) {
        canvas.width=Math.round(w*ratio);
        canvas.height=Math.round(h*ratio);
      }
      ctx.setTransform(ratio,0,0,ratio,0,0);
      ctx.fillStyle='#102338';
      ctx.fillRect(0,0,w,h);
      const text=(s,x,y,color='#c8e3f7',align='left',size=12)=>{
        ctx.font='500 '+size+'px "Segoe UI", sans-serif';
        ctx.fillStyle=color;
        ctx.textAlign=align;
        ctx.textBaseline='middle';
        ctx.fillText(s,x,y);
      };
      const line=(x,y,x2,y2,c,weight=1)=>{
        ctx.beginPath();
        ctx.moveTo(x,y);
        ctx.lineTo(x2,y2);
        ctx.lineWidth=weight;
        ctx.strokeStyle=c;
        ctx.stroke();
      };
      const circle=(x,y,r,fill,border,thick=1.5)=>{
        ctx.beginPath();
        ctx.arc(x,y,r,0,2*Math.PI);
        if (fill) {ctx.fillStyle=fill;ctx.fill();}
        ctx.lineWidth=thick;
        ctx.strokeStyle=border;
        ctx.stroke();
      };
      if (!solution) {
        layoutData=null;
        text('Проверьте данные в форме',w/2,h/2,'#fcc393','center',14);
        return;
      }
      const p=input, s=solution, q=s.q, round=p.shape==='round';
      const a=p.w/2, b=round?a:p.h/2, scale=Math.min((w-52)/(2*a),(h-130)/(2*b));
      const ox=w/2, oy=(h-24)/2, halfW=a*scale, halfH=b*scale;
      const sx=x=>ox+scale*x, sy=y=>oy-scale*y;
      const points=s.fasteners.map(pt=>({x:sx(pt.x),y:sy(pt.y)}));
      const force={x:sx(p.ex),y:sy(p.ey)};
      layoutData={ox,oy,scale,points,force};
      for (let i=ox%23;i<w;i+=23) line(i,0,i,h,'#21364a');
      for (let j=oy%23;j<h;j+=23) line(0,j,w,j,'#21364a');
      text(round?'Ø '+fmt(p.w)+' мм':fmt(p.w)+' × '+fmt(p.h)+' мм',14,20);
      text('Fz = '+fmt(p.F*p.load/100)+' кН',w-14,20,'#ffe899','right');
      const plate=new Path2D();
      if (round) plate.arc(ox,oy,halfW,0,2*Math.PI);
      else plate.rect(ox-halfW,oy-halfH,2*halfW,2*halfH);
      const surface=new Path2D(plate);
      if (p.bore>0) {
        surface.moveTo(ox+p.bore*scale/2,oy);
        surface.arc(ox,oy,p.bore*scale/2,0,2*Math.PI);
      }
      for (const pt of points) {
        surface.moveTo(pt.x+p.hole*scale/2,pt.y);
        surface.arc(pt.x,pt.y,p.hole*scale/2,0,2*Math.PI);
      }
      ctx.save();
      ctx.clip(surface,'evenodd');
      const colors=gapMode?['#274863','#906572','#ed8261','#ffbc78','#ffe7a4']
        :['#204972','#266ec0','#21b0c1','#6cd8aa','#ffe68d'];
      function shade(x1,y1,x2,y2) {
        const g=ctx.createLinearGradient(x1,y1,x2,y2);
        colors.forEach((c,i)=>g.addColorStop(i/(colors.length-1),c));
        return g;
      }
      const dx=q[1]/halfW, dy=-q[2]/halfH, grad=Math.hypot(dx,dy);
      const low=-s.pMax/p.k, high=s.gap;
      const nx=grad?dx/grad:1, ny=grad?dy/grad:0;
      const extreme=gapMode?high:low;
      const r0=grad?-q[0]/grad:0, re=grad?(extreme-q[0])/grad:0;
      const field=grad && Math.abs(re-r0)<1e10 && Math.abs(re-r0)>1e-8
        ?shade(ox+r0*nx,oy+r0*ny,ox+re*nx,oy+re*ny)
        : colors[extreme===0?0:colors.length-1];
      ctx.fillStyle=field;
      ctx.fillRect(0,0,w,h);
      if (high>1e-10 && !gapMode) {
        ctx.save();
        ctx.translate(ox,oy);
        ctx.rotate(Math.atan2(ny,nx));
        const l=Math.hypot(w,h), start=low===0?-l:r0;
        ctx.fillStyle='#5e4249';
        ctx.fillRect(start,-l,2*l,2*l);
        for (let i=-3*l;i<3*l;i+=9) line(start,i,start+2*l,i+2*l,'#c48570',1.2);
        ctx.restore();
      }
      if (high>1e-10 && low<0) {
        const d=Math.hypot(w,h);
        line(ox+r0*nx-d*ny,oy+r0*ny+d*nx,ox+r0*nx+d*ny,oy+r0*ny-d*nx,'#ffdea6',1.6);
      }
      ctx.restore();
      ctx.lineWidth=1.2;
      ctx.strokeStyle='#b8d7f0';
      ctx.stroke(surface);
      ctx.setLineDash([6,4]);
      line(ox-halfW-10,oy,ox+halfW+10,oy,'#deefffad');
      line(ox,oy-halfH-10,ox,oy+halfH+10,'#deefffad');
      ctx.setLineDash([]);
      text('X',ox+halfW+16,oy,'#cbe6fa','center',11);
      text('Y',ox,oy-halfH-16,'#cbe6fa','center',11);
      const drawBolt=i=>{
        const pt=points[i], bolt=s.fasteners[i];
        const clearance=Math.min(...points.map((other,j)=>i===j?Infinity:Math.hypot(other.x-pt.x,other.y-pt.y)));
        const ring=i===selected?11:clamp(clearance/2-1,4,11);
        const border=exceeds(bolt.stress,p.limit)?'#ff775f':i===selected?'#ffcf6a':'#d7f0ff';
        circle(pt.x,pt.y,ring,'#0e2035',border,i===selected?2.8:1.4);
        if (ring>=7) text(String(i+1),pt.x,pt.y,border,'center',Math.min(12,ring+2));
      };
      points.forEach((_,i)=>{if (i!==selected) drawBolt(i);});
      if (selected>=0) drawBolt(selected);
      if (force.x>10 && force.x<w-10 && force.y>33 && force.y<h-76) {
        circle(force.x,force.y,9,'#ffca65','#493a20',selected===-1?3:1.2);
        text('F',force.x,force.y,'#302413','center',13);
      }
      const barY=h-41, bound=gapMode?s.gap*1000:s.pMax;
      text(gapMode?'Зазор, мкм':'Давление, МПа',15,barY-14);
      if (!gapMode && s.gap>1e-10) text('▧  Раскрытие',w-15,barY-14,'#ffc091','right');
      ctx.fillStyle=bound>1e-10?shade(15,0,w-15,0):colors[0];
      ctx.fillRect(15,barY,w-30,7);
      text('0',15,h-18);
      if (bound>1e-10) {
        text(fmt(bound/2,3),w/2,h-18,'#c8e3f7','center');
        text(fmt(bound,3),w-15,h-18,'#c8e3f7','right');
      }
    }

    function selectionText() {
      if (!solution) return 'Измените параметры или выберите новую раскладку болтов.';
      if (selected<0) return 'Сила F · x '+fmt(input.ex)+' мм · y '+fmt(input.ey)+' мм';
      const pt=solution.fasteners[selected];
      return 'Болт '+pt.id+' · x '+fmt(pt.x)+' · y '+fmt(pt.y)+' мм · '+fmt(pt.force)+' кН · '+fmt(pt.stress,1)+' МПа';
    }

    function stop() {
      if (timer!==null) clearInterval(timer);
      timer=null;
      play.textContent='Пуск';
      play.setAttribute('aria-pressed','false');
    }
    function render(data) {
      input=data.input;
      solution=data.result;
      if (!changeFromTimer || !solution) stop();
      if (lastCount!==input.rows.length) {
        count.value=String(input.rows.length);
        lastCount=input.rows.length;
      }
      selected=Math.min(selected,lastCount-1);
      slider.value=String(Number.isFinite(input.load)?input.load:0);
      play.disabled=!solution;
      el('load').textContent=Number.isFinite(input.load)?fmt(input.load)+' %':'—';
      el('contact').textContent=solution?'Контакт '+fmt(solution.contact,1)+' %':'';
      const event=solution?.event;
      el('event').hidden=!event;
      if (event) {
        el('event').textContent=event.type+(event.factor===null?'':' · '+fmt(100*event.factor,2)+' %');
        el('event').disabled=event.factor===null || event.factor>2;
        el('event').title=el('event').disabled?'Вне диапазона 0–200 %':'Перейти к этой доле нагрузки';
      }
      status.textContent=selectionText();
      display();
    }
    function remember() {
      const {rows,ex,ey}=api.get().raw;
      previous={rows:rows.map(row=>({...row})),ex,ey};
      el('undo').disabled=false;
    }
    function propose(mode) {
      stop();
      try {
        const proposed=layout(input,Number(count.value),mode==='ring');
        remember();
        selected=0;
        api.update({rows:proposed});
      } catch (error) {
        status.textContent=error.message+' Попробуйте другую раскладку или число болтов.';
      }
    }

    function movePoint(x,y) {
      if (selected===-1) {
        api.update({ex:x,ey:y});
        return;
      }
      const points=input.rows.map((v,i)=>i===selected?{...v,x,y}:{...v});
      try { geometry({...input,rows:points}); }
      catch (error) {status.textContent=error.message;return;}
      api.update({rows:points});
    }
    function hit(e) {
      const r=canvas.getBoundingClientRect();
      return {x:e.clientX-r.left,y:e.clientY-r.top};
    }
    canvas.addEventListener('pointerdown', e=>{
      if (!layoutData || drag || e.button!==0) return;
      stop();
      const p=hit(e);
      let nearest=16, index=null;
      [layoutData.force,...layoutData.points].forEach((pt,i)=>{
        const d=Math.hypot(pt.x-p.x,pt.y-p.y);
        if (d<nearest) {nearest=d;index=i-1;}
      });
      if (index===null) return;
      selected=index;
      const pt=index===-1?layoutData.force:layoutData.points[index];
      drag={id:e.pointerId,x:pt.x-p.x,y:pt.y-p.y,start:true};
      canvas.setPointerCapture(e.pointerId);
      canvas.focus({preventScroll:true});
      status.textContent=selectionText();
      display();
    });
    canvas.addEventListener('pointermove', e=>{
      if (!drag || e.pointerId!==drag.id || !layoutData) return;
      if (drag.start) {remember();drag.start=false;}
      const p=hit(e), {ox,oy,scale}=layoutData;
      const snap=value=>e.shiftKey?Math.round(value*10)/10:Math.round(value);
      movePoint(snap((p.x+drag.x-ox)/scale),snap((oy-p.y-drag.y)/scale));
    });
    canvas.addEventListener('lostpointercapture',()=>{drag=null;status.textContent=selectionText();});
    canvas.addEventListener('dblclick',e=>{
      if (!layoutData) return;
      stop();
      const {ox,oy,scale}=layoutData, point=hit(e);
      const x=Math.round((point.x-ox)/scale), y=Math.round((oy-point.y)/scale);
      if (input.rows.length>=schema.max) {status.textContent='Достигнут предел 32 болта.';return;}
      const rows=[...input.rows,{...input.rows[0],x,y}];
      try {geometry({...input,rows});}
      catch (error) {status.textContent=error.message;return;}
      remember();
      selected=rows.length-1;
      api.update({rows});
    });
    canvas.addEventListener('keydown',e=>{
      if (solution && (e.key==='PageUp'||e.key==='PageDown')) {
        e.preventDefault();
        const n=input.rows.length+1;
        selected=(selected+1+(e.key==='PageUp'?-1:1)+n)%n-1;
        status.textContent=selectionText();
        display();
        return;
      }
      const direction={ArrowUp:[0,1],ArrowDown:[0,-1],ArrowLeft:[-1,0],ArrowRight:[1,0]}[e.key];
      if (!solution || !direction) return;
      e.preventDefault();
      stop();
      if (!e.repeat) remember();
      const delta=e.shiftKey?0.1:1;
      const {x,y}=selected===-1?{x:input.ex,y:input.ey}:input.rows[selected];
      movePoint(Number((x+direction[0]*delta).toFixed(6)),Number((y+direction[1]*delta).toFixed(6)));
    });
    for (const mode of ['gap','pressure']) {
      el(mode).addEventListener('click',()=>{
        gapMode=mode==='gap';
        el('gap').setAttribute('aria-pressed',String(gapMode));
        el('pressure').setAttribute('aria-pressed',String(!gapMode));
        display();
      });
    }
    el('ring').addEventListener('click',()=>propose('ring'));
    el('frame').addEventListener('click',()=>propose('frame'));
    el('undo').addEventListener('click',()=>{
      if (!previous) return;
      stop();
      api.update(previous);
      previous=null;
      el('undo').disabled=true;
    });
    slider.addEventListener('input',()=>{stop();api.update({load:Number(slider.value)});});
    el('nominal').addEventListener('click',()=>{stop();api.update({load:100});});
    el('event').addEventListener('click',()=>{
      if (solution && !el('event').disabled) api.update({load:100*solution.event.factor});
    });
    play.addEventListener('click',()=>{
      if (timer!==null) { stop();return; }
      const target=input.load || 100;
      let frame=0;
      play.textContent='Стоп';
      play.setAttribute('aria-pressed','true');
      function tick() {
        changeFromTimer=true;
        api.update({load:frame===60?target:Math.round(target*frame/60*10)/10});
        changeFromTimer=false;
        if (++frame>60) stop();
      }
      timer=setInterval(tick,55);
      tick();
    });
    const resize=new ResizeObserver(display);
    resize.observe(canvas);
    return {render,stop,destroy(){stop();resize.disconnect();}};
  }

  if (typeof module==='object') module.exports=tools;
  else root.SoftneerJoint=tools;
})(globalThis);
