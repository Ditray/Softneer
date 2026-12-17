// Quasi-static slice model of an external involute pair. Deflections in µm.
(function(root){
  'use strict';
  const node=typeof module==='object';
  const {num:f,table,metrics,form,check}=node?require('./engineering'):root.SoftneerEngineering;
  const drive=node?require('./drivetrain'):root.SoftneerDrivetrain;
  const duty=node?require('./duty'):root.SoftneerDuty;
  const beam=node?require('./stepped'):root.SoftneerStepped;
  const {abs,sqrt,max,min,PI}=Math;
  const base=form('contact',{
    'Внешняя пара':{
      module:['mₙ, мм',3,.1,100],width:['b, мм',32,.1,5000],z1:['z₁',21,8,1000],z2:['z₂',58,8,1000],
      angle:['αₙ, °',20,15,30],helix:['β, °',18,-45,45],x1:['x₁',.32,-1,1.5],x2:['x₂',.04,-1,1.5],
      torque:['Момент, Н·м',120,.001,1e7],stiffness:['c, Н/(мм·мкм)',14,.01,1e4],
      modulus:['E*, ГПа',115,.1,1000],tilt:['Перекос, мрад',.25,-20,20],
      mode:['Нагрузка','single',{single:'Заданный момент',cycle:'Сохранённый цикл'}]
    },
    'Суммарные модификации, мкм':{
      entry:['Вход в контакт',5,0,500],exit:['Выход',5,0,500],length:['Участок, %',25,1,50],
      crown:['Бочкообразность',6,0,500],lead:['Наклон на b',0,-500,500],end:['Разгрузка краёв',0,0,500]
    },
    'Поиск варианта':{
      limit:['Предел, мкм',16,1,200],priority:['Вес ошибки, %',50,0,100],
      position:['На валу x, мм',120,0,1e5],axis:['Проекция угла','slopeY',{slopeY:'Плоскость Y',slopeZ:'Плоскость Z'}]
    }
  });
  const clean={entry:0,exit:0,crown:0,lead:0,end:0};
  // Sample a base pitch and all engaged tooth pairs. Strip stiffness refers
  // to projected width, including any user calibration for helix angle.
  function geometry(p,n=25,steps=40){
    const g=drive.helicalPair({...p,rpm:0});
    const line=g.center*Math.sin(g.workingAngle*PI/180);
    const start=line-sqrt(g.wheel.tip**2-g.wheel.base**2);
    const pitch=2*PI*g.pinion.base/p.z1;
    check(start>0&&start+g.contact*pitch<line&&g.contact>=1,'Проверьте интерференцию и торцовое перекрытие εα ≥ 1.');
    check(g.faceContact<50,'Слишком большое осевое перекрытие.');
    const phases=[];
    for(let i=0;i<steps;i++){
      const strips=[];
      for(let j=0;j<n;j++){
        const w=(j+.5)/n-.5;
        let s=(i+.5)/steps+w*Math.sign(p.helix)*g.faceContact;
        s-=Math.floor(s);
        for(;s<g.contact;s++){
          const u=s/g.contact,h=start+s*pitch;
          const radius=h*(line-h)/line;
          strips.push({j,w,u,c:p.modulus*1000/(PI*radius),
            left:max(0,1-u*100/p.length)**2,right:max(0,1-(1-u)*100/p.length)**2,
            edge:max(0,10*abs(w)-4)**2});
        }
      }
      phases.push(strips);
    }
    return {phases,n,dw:p.width/n,g,forcePerTorque:Math.hypot(g.ft,g.fr,g.fa)/p.torque};
  }
  function analyze(p,mesh,moment,details){
    const force=moment*mesh.forcePerTorque;
    const {dw,n,phases}=mesh;
    const map=details?Array.from({length:32},()=>Array(n).fill(0)):null;
    const wave=[];
    let pressure=0,lineLoad=0,error=0,edge=0;
    for(const strips of phases){
      const offset=p.tilt*p.width+p.lead;
      let total=0;
      for(const a of strips){
        a.gap=a.w*offset+4*a.w*a.w*p.crown+a.left*p.entry+a.right*p.exit+a.edge*p.end;
        total+=a.gap;
      }
      // Remove unloaded strips until the active set no longer changes.
      const approach=force/(dw*p.stiffness);
      let count=strips.length,delta=(approach+total)/count;
      for(;;){
        let size=0,sum=0;
        for(const a of strips)if(a.gap<delta){sum+=a.gap;size++;}
        check(size>0,'Нагрузка ниже разрешения модели.');
        if(size===count)break;
        delta=(approach+sum)/size;count=size;
      }
      let transmitted=0;
      for(const a of strips){
        const q=max(0,delta-a.gap)*p.stiffness;
        const h=sqrt(q*a.c);
        if(map){const row=map[min(map.length-1,Math.floor(a.u*map.length))];row[a.j]=max(row[a.j],h);}
        transmitted+=q*dw;
        lineLoad=max(lineLoad,q);pressure=max(pressure,h);
        if(a.j===0||a.j===n-1)edge=max(edge,h);
      }
      error=max(error,abs(transmitted-force)/force);
      wave.push(delta);
    }
    check(error<1e-6,'Нарушен баланс усилий.');
    return {force,pressure,lineLoad,edge,pp:max(...wave)-min(...wave),error,...(details?{wave,map}:{})};
  }
  function cases(p,rows){
    if(p.mode==='single')return [{torque:p.torque,percent:100}];
    const cycle=duty.normalize(rows).filter(r=>r.torque!==0);
    check(cycle.length&&new Set(cycle.map(r=>r.mode)).size===1,'Для контакта нужен один путь передачи момента под нагрузкой.');
    check(new Set(cycle.map(r=>Math.sign(r.torque))).size===1,'Рассчитайте стороны зуба при реверсе отдельно.');
    return cycle.map(v=>({...v,torque:abs(v.torque)}));
  }
  function solve(raw={},rows){
    const p=base.normalize(raw),loads=cases(p,rows),mesh=geometry(p);
    const peak=max(...loads.map(m=>m.torque));
    const results=loads.map(m=>({...m,before:analyze({...p,...clean},mesh,m.torque,false),
      after:analyze(p,mesh,m.torque,m.torque===peak)}));
    return {results,peak:results.find(m=>m.torque===peak),warnings:mesh.g.warnings};
  }
  function optimize(raw={},rows){
    const p=base.normalize(raw),loads=cases(p,rows),mesh=geometry(p);
    const original=loads.map(m=>analyze({...p,...clean},mesh,m.torque,false));
    const weight=p.priority/100;
    const score=v=>loads.reduce((s,m,i)=>{
      const a=analyze(v,mesh,m.torque,false);
      return s+m.percent/100*(weight*a.pp/max(.1,original[i].pp)+(1-weight)*a.pressure/original[i].pressure);
    },0);
    let params={...p};
    for(const k of Object.keys(clean))params[k]=max(-p.limit,min(p.limit,p[k]));
    let best=score(params),count=1;
    // Coordinate descent at successively smaller step sizes, including
    // current point, unmodified surface and both signs of lead correction.
    function consider(v){
      const value=score(v);count++;
      if(value<best){best=value;params=v;}
    }
    consider({...p,...clean});
    for(const step of [p.limit/2,p.limit/4,p.limit/8,p.limit/16]){
      for(const k of ['lead','crown','entry','exit','end']){
        const centre=params[k];
        for(const i of [-2,-1,1,2]){
          const x=centre+i*step;
          if(x< (k==='lead'?-p.limit:0)||x>p.limit)continue;
          consider({...params,[k]:x});
        }
      }
    }
    return {params,best,count};
  }

  function view(r){
    const {after:a,torque}=r.peak;
    const rects=a.map.map((row,i)=>row.map((v,j)=>{
      const t=v/a.pressure;
      const color=v===0?'#edf2f4':'hsl('+(185-165*t)+' 63% '+(88-46*t)+'%)';
      return '<rect width="15.3" height="6.3" x="'+(j*15)+'" y="'+(6*i)+'" fill="'+color+'"><title>Полоса '+(j+1)+' · '+f(v,1)+' МПа</title></rect>';
    }).join('')).join('');
    const low=min(...a.wave),h=max(.001,a.pp);
    const line=a.wave.concat(a.wave[0]).map((v,i)=>(i*205/a.wave.length)+','+(150-120*(v-low)/h)).join(' ');
    return metrics([['Пик, МПа',f(a.pressure,1)],['Край, МПа',f(a.edge,1)],['Размах, мкм',f(a.pp)],['Макс. Н/мм',f(a.lineLoad,1)]])+
      '<h2>Пятно контакта при '+f(torque)+' Н·м · огибающая давлений</h2>'+
      '<svg viewBox="0 0 640 256" role="img" aria-label="Давление по профилю и ширине, ошибка за один шаг" class="ct-map">'+
      '<g transform="translate(4 25)">'+rects+'<text y="-7">Вход</text><text y="211">Выход</text><text x="135" y="211">Ширина венца →</text></g>'+
      '<g transform="translate(425 25)"><text y="-7">Сближение, мкм</text><path d="M0 30H205M0 150H205" stroke="#becdd3"/>'+
      '<polyline points="'+line+'" fill="none" stroke="#007367" stroke-width="2"/><text y="25">'+f(max(...a.wave))+'</text><text y="167">'+f(low)+'</text><text y="190">Один шаг зацепления</text></g></svg>'+
      '<p><span class="ct-scale"></span> 0 … '+f(a.pressure,1)+' МПа · серый означает отсутствие нагруженных точек</p>'+
      '<h2>Без коррекций → с коррекциями</h2>'+table(['Н·м','Время, %','Пик, МПа','Размах, мкм','На краю, МПа'],r.results.map(m=>[f(m.torque),m.percent,...['pressure','pp','edge'].map(k=>f(m.before[k],2)+' → '+f(m.after[k],2))]))+
      '<p>Нормальная сила '+f(a.force,1)+' Н · невязка '+a.error.toExponential(1)+' · оценка по полосам.</p>'+r.warnings.map(t=>'<p class="dc-error">'+t+'</p>').join('');
  }
  function mount(host,opts){
    const {read,tools,project,getCycle,announce}=opts;
    return base.mount(host,opts,{
      compute:p=>solve(p,p.mode==='cycle'?getCycle():null),view,
      actions:[['pair','Из расчёта пары'],['shaft','Угол из вала'],['opt','Подобрать коррекции'],['clear','Без коррекций']],
      action:(id,last,set)=>{
        if(id==='pair'){
          const q=project.parseDraft(tools.helical,{...project.defaultInput(tools.helical),...read('helical')},'helical');
          set(q);return;
        }
        if(id==='clear'){set(clean);return;}
        check(last,'Исправьте ввод.');
        const p=last.input;
        if(id==='shaft'){
          const shaft=read('stepped');
          check(shaft,'Сохраните расчёт ступенчатого вала.');
          const {curve}=beam.solve(shaft,shaft.cycle?getCycle():null);
          const j=curve.findIndex(a=>a.x>=p.position);
          check(j>=0,'Сечение за пределами вала.');
          const a=curve[max(0,j-1)],b=curve[j];
          const tilt=a[p.axis]+(b[p.axis]-a[p.axis])*(p.position-a.x)/(b.x-a.x||1);
          set({tilt:tilt*1000});
          announce('Взята проекция наклона одного вала в пиковом режиме. Проверьте знак.');return;
        }
        const {params,count}=optimize(p,p.mode==='cycle'?getCycle():null);
        set(params);announce('Проверено вариантов коррекций · '+count);
      },
      notes:'Внешнее зацепление. 25 полос по ширине, 40 фаз основного шага. Задайте суммарные модификации обоих зубьев. Наклон на ширине складывается с перекосом. Снятие материала квадратичное. Нагрузка распределена по независимым пружинам, давление оценено по Герцу с торцовыми радиусами. E* — приведённый модуль двух материалов. При поиске минимизируются относительные размах сближения и пиковое давление с учётом времени. Карта показывает максимумы по фазам. Проверьте результат контактным расчётом с учётом действительной жёсткости и погрешностей.'
    });
  }
  const api={normalize:base.normalize,solve,optimize,mount};
  if(node)module.exports=api;else root.SoftneerContact=api;
})(globalThis);
