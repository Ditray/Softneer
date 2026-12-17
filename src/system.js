(function(root){
  'use strict';
  const node=typeof module==='object';
  const {num:f,table,metrics,form,check}=node?require('./engineering'):root.SoftneerEngineering;
  const {assembly}=node?require('./assembly'):root.SoftneerAssembly;
  const bearing=node?require('./bearing-picker'):root.SoftneerBearingPicker;
  const thermal=node?require('./thermal'):root.SoftneerThermal;
  const duty=node?require('./duty'):root.SoftneerDuty;
  const {min,max,abs,PI,sqrt}=Math;
  const base=form('system',{
    'Режимы и опоры':{
      source:['Какие данные использовать','assembly',{assembly:'Режим или цикл сборки',shared:'Общий цикл проекта',active:'Только активная передача'}],
      safety:['Статика S₀ мин.',1.5,.1,100],maxD:['D макс., мм · 0 без',0,0,5000],
      lubricant:['Смазывание опор','oil',{oil:'Масло',grease:'Пластичная смазка'}]
    },
    'Крутильные колебания':{
      stiffness:['c, Н/(мм·мкм)',14,.01,1e4],density:['ρ, кг/м³',7850,1,30000],
      motor:['J входа, кг·м²',.02,0,1e5],load:['J на выход, кг·м²',.05,0,1e5],
      band:['Зона риска, ± %',10,.01,50],harmonic:['Гармоника',1,1,20]
    },
    'Для отдельной проверки':{
      point:['Строка цикла',1,1,32],shaft:['№ вала',1,1,99],pair:['№ пары',1,1,24]
    }
  });
  // Jacobi diagonalisation of the real symmetric mass-normalized stiffness.
  function eigen(A){
    const scale=max(...A.map((row,i)=>row[i]));
    for(let iter=0;iter<80;iter++){
      let error=0;
      for(let i=0;i<A.length;i++)for(let j=i+1;j<A.length;j++){
        const a=A[i][j];error=max(error,abs(a));
        if(abs(a)<scale*1e-14)continue;
        const t=.5*Math.atan2(2*a,A[j][j]-A[i][i]),c=Math.cos(t),s=Math.sin(t);
        const x=A[i][i],y=A[j][j];
        A[i][i]=x*c*c-2*a*s*c+y*s*s;
        A[j][j]=x*s*s+2*a*s*c+y*c*c;
        A[i][j]=A[j][i]=0;
        for(let l=0;l<A.length;l++)if(l!==i&&l!==j){
          const u=A[l][i],v=A[l][j];
          A[l][i]=A[i][l]=u*c-v*s;
          A[l][j]=A[j][l]=u*s+v*c;
        }
      }
      if(error<scale*1e-12)return A.map((r,i)=>r[i]).sort((a,b)=>a-b);
    }
    throw Error('Не удалось разделить собственные частоты.');
  }
  function vibration(state,p){
    const {shafts,meshes}=state;
    const J=(d,h)=>p.density*PI*h*d**4*1e-15/32;
    const inertias=shafts.map(s=>J(s.d,s.settings.span)+(s.id===1?p.motor:0)+(s.output?p.load:0));
    const K=shafts.map(()=>shafts.map(()=>0));
    for(const m of meshes){
      const ids=[m.from,m.to].map(id=>shafts.findIndex(s=>s.id===id));
      const gears=[m.pinion,m.wheel];
      ids.forEach((i,u)=>{
        const d=shafts[i].d;
        check(d<gears[u].root*2,'Пара '+m.id+' · диаметр вала превышает диаметр впадин.');
        inertias[i]+=J(2*gears[u].tip,m.width)-J(d,m.width);
        ids.forEach((j,v)=>{K[i][j]+=p.stiffness*m.width*gears[u].base*gears[v].base;});
      });
    }
    const lambdas=eigen(K.map((row,i)=>row.map((v,j)=>v/sqrt(inertias[i]*inertias[j]))));
    check(lambdas[1]>1e-12*lambdas.at(-1)&&abs(lambdas[0])<1e-9*lambdas.at(-1),'Проверьте диапазон инерций и жёсткости.');
    const hz=lambdas.slice(1).map(v=>sqrt(v)/(2*PI));
    return {inertias,hz,crossings:meshes.map(m=>{
      const excitation=p.harmonic*m.z1*abs(m.rpmIn)/60;
      const natural=hz.reduce((a,b)=>abs(excitation/a-1)<abs(excitation/b-1)?a:b);
      const gap=100*abs(excitation/natural-1);
      return {id:m.id,excitation,natural,gap,critical:abs(shafts[0].rpm)*natural/excitation,risk:gap<=p.band};
    })};
  }
  function normalize(raw={}){
    const p=base.normalize(raw),seats=raw.seats??{};
    check(typeof seats==='object'&&!Array.isArray(seats),'Проверьте шейки валов.');
    p.seats=Object.fromEntries(Object.entries(seats).map(([id,d])=>{
      check(/^[1-9][0-9]?[AB]$/.test(id)&&bearing.catalog.some(v=>v.d===d),'Проверьте диаметр шейки.');
      return [id,d];
    }));
    return p;
  }
  function supportSelection(points,input,p,heat){
    const items=[];
    const shafts=new Map(points.flatMap(r=>r.state.shafts.map(s=>[s.id,s.d])));
    for(const [id,body] of shafts)for(const side of ['A','B']){
      const custom=p.seats[id+side],d=custom??body;
      const rows=points.map(({state,percent})=>{
        const s=state.shafts.find(a=>a.id===id);
        return {percent,rpm:s?.rpm??0,fr:s?s.supports.find(v=>v.side===side).force/1000:0,fa:0};
      });
      const candidates=bearing.calculate({diameter:d,target:input.target,cycle:true,lubricant:p.lubricant,
        safety:p.safety,maxD:p.maxD,maxB:0},rows);
      const b=candidates.find(v=>v.ok)??candidates.at(-1);
      const need=b?max(...rows.map(r=>thermal.reference(abs(r.rpm),(d+b.D)/2)||0)):0;
      items.push({id,side,body,custom,d,rows,peak:max(...rows.map(v=>v.fr)),model:b?.id??null,
        ok:!!b?.ok,reasons:b?b.reasons:['Нет Ø в каталоге'],hours:b?.hours??null,
        kappa:heat&&need&&p.lubricant==='oil'?heat.nu/need:null});
    }
    return items;
  }
  function solve(raw,input,oil={},cycle){
    const p=normalize(raw);
    for(const k of ['point','shaft','pair','harmonic'])check(Number.isInteger(p[k]),'Для номеров и гармоники нужны целые числа.');
    const q={...input};
    if(p.source==='shared')Object.assign(q,duty.patch('assembly',cycle));
    if(p.source==='active')q.cycle='';
    const {points,model}=assembly.operatingPoints(q);
    const mean=key=>points.reduce((s,v)=>s+v.percent/100*v.state[key],0);
    const loss=mean('loss'),useful=mean('useful'),power=loss+useful;
    const settings=thermal.normalize(oil);
    const load=points.map(v=>({percent:v.percent,mode:v.mode,rpm:v.rpm,torque:30000*v.power/(PI*v.rpm),fr:0,fa:0}));
    // Mesh efficiencies already include the losses of each active branch.
    // Replace the thermal form's mesh coefficient by the cycle-weighted one.
    let heat,heatIssue;
    try{heat=thermal.solve({...settings,ua:q.ua,ambient:q.ambient,source:'cycle',mesh:100*loss/power},load);}
    catch(e){heatIssue=e.message;}
    const supports=supportSelection(points,q,p,heat);
    const states=points.map(({state,mode,rpm,percent,power})=>{
      let dynamic,issue;
      try{dynamic=vibration(state,p);}catch(e){issue=e.message;}
      return {mode,rpm,percent,power,loss:state.loss,useful:state.useful,issue,dynamic,
        shafts:state.shafts.map(s=>({id:s.id,rpm:s.rpm,stress:s.stress,deflection:s.deflection,settings:s.settings})),
        meshes:state.meshes.map(m=>({id:m.id,from:m.from,to:m.to,pair:{...m.gearInput,width:m.width,helix:0,x1:0,x2:0}})),
        warnings:state.warnings};
    });
    return {states,loss,power,useful,heat,heatIssue,vg:settings.vg,supports,
      parameters:dimensions(q).concat(supports.map(s=>({name:'SN_S'+s.id+'_'+s.side+'_Seat',value:s.d,unit:'mm'}))),mounts:model.mounts.length,target:q.target};
  }

  function dimensions(q){
    const params=[];
    function add(key,value,unit='mm'){
      check(Number.isFinite(value),'Проверьте размер '+key);
      params.push({name:'SN_'+key,value,unit});
    }
    add('Span',q.span);add('Alpha',q.alpha,'deg');add('S1_D',q.diameter);
    const seen=new Set();
    q.rows.forEach((v,i)=>{
      const key='P'+(i+1)+'_';
      if(!seen.has(v.to)){seen.add(v.to);add('S'+v.to+'_D',v.d);}
      add(key+'Module',v.module);add(key+'Width',v.width);add(key+'X',v.x);
      add(key+'Azimuth',v.angle,'deg');add(key+'Center',(v.z1+v.z2)*v.module/2);
      add(key+'Z1',v.z1,'ul');add(key+'Z2',v.z2,'ul');
    });
    return params;
  }
  function ilogic(params){
    const units={mm:['kMillimeterLengthUnits',.1],deg:['kDegreeAngleUnits',PI/180],ul:['kUnitlessUnits',1]};
    return ['Sub Main()', '  Dim doc As Inventor.Document = ThisDoc.Document',
      '  If doc.DocumentType <> Inventor.DocumentTypeEnum.kAssemblyDocumentObject AndAlso doc.DocumentType <> Inventor.DocumentTypeEnum.kPartDocumentObject Then Return',
      '  Dim tr As Inventor.Transaction = ThisApplication.TransactionManager.StartTransaction(doc, "Softneer")',
      '  Try','    Dim pars As Inventor.UserParameters = ThisDoc.Document.ComponentDefinition.Parameters.UserParameters',
      ...params.map(({name,value,unit})=>{
        check(/^SN_[A-Za-z0-9_]+$/.test(name)&&Number.isFinite(value)&&Object.hasOwn(units,unit),'Проверьте параметры Inventor.');
        const [type,scale]=units[unit];
        return '    pars.AddByValue("'+name+'", '+Number((value*scale).toPrecision(14))+'R, Inventor.UnitsTypeEnum.'+type+')';
      }),
      '    tr.End()', '  Catch ex As System.Exception','    tr.Abort()','    Throw','  End Try','End Sub',''].join('\r\n');
  }
  function crossings(d,v){
    if(!d)return '<p class="eng-warn">'+v+'</p>';
    return '<p>Собственные частоты · '+d.hz.map(h=>f(h,1)).join(' / ')+' Гц</p>'+
      table(['Пара','Возб., Гц','Ближайшая, Гц','Вход, об/мин¹','Отстройка'],d.crossings.map(u=>[u.id,f(u.excitation),f(u.natural),f(u.critical,0),
        (u.risk?'<strong class="eng-warn">Риск · </strong>':'')+f(u.gap,1)+' %']));
  }
  function seat(s){
    const sizes=[...new Set(bearing.catalog.map(b=>b.d))].sort((a,b)=>a-b);
    const id=s.id+s.side;
    return '<select class="button" aria-label="Шейка '+id+'" data-seat="'+id+'"><option value="">Вал '+f(s.body)+'</option>'+
      sizes.map(v=>'<option '+(s.custom===v?'selected ':'')+'value="'+v+'">'+v+'</option>').join('')+'</select>';
  }
  function view(r,p){
    const h=r.heat,selected=r.states[p.point-1];
    const ok=r.supports.filter(b=>b.ok).length;
    return metrics([['Вход, кВт',f(r.power)],['Потери пар, Вт',f(r.loss*1000,1)],['Масло VG '+r.vg+', °C',f(h?.t,1)],['Опор подобрано',ok+' / '+r.supports.length]])+
      (h?'<p>С учётом уплотнений, опор и масла · '+f(h.heat,1)+' Вт · КПД '+f(h.efficiency,2)+' %</p>':'<p class="eng-warn">Тепловой расчёт · '+r.heatIssue+'</p>')+
      '<h2>Режимы сборки · '+r.mounts+' валов</h2>'+table(['№','КПП','%','об/мин','Выход пар, кВт','Потери пар, Вт','Частоты'],r.states.map((m,i)=>[i+1,m.mode,m.percent,m.rpm,f(m.useful),f(1000*m.loss,1),!m.dynamic?'—':m.dynamic.crossings.some(v=>v.risk)?'Риск':'Вне зоны']))+
      '<h2>Подбор NTN на '+f(r.target,0)+' ч · по всему циклу</h2>'+
      table(['Опора','Ø, мм','Пик, кН','NTN','L₁₀h, ч','Мин. κ','Проверка'],r.supports.map(b=>[b.id+b.side,seat(b),f(b.peak),b.model??'—',f(b.hours,0),f(b.kappa,2),b.ok?'По критериям':b.reasons.join(', ')]))+
      '<small>Выберите диаметр шейки отдельно. Он влияет на подбор и экспорт. Для проверки ступеней откройте расчёт вала. При отказе показан старший из рассмотренных типоразмеров и причина отказа. κ выводится для масла.</small>'+
      (selected?'<h2>Строка '+p.point+' · валы и крутильные колебания</h2>'+
        table(['Вал','об/мин','σ экв., МПа','Прогиб, мкм'],selected.shafts.map(s=>[s.id,f(s.rpm),f(s.stress),f(s.deflection*1000)]))+
        crossings(selected.dynamic,selected.issue)+'<small>¹ Входная частота вращения при совпадении с ближайшей собственной частотой.</small>'+
        selected.warnings.map(w=>'<p class="eng-warn">'+w+'</p>').join(''):'<p class="eng-warn">Выберите существующую строку цикла.</p>')+
      '<p><a href="#gearbox/thermal">Изменить масло и калибровку потерь</a> · <a href="#assembly">Редактировать сборку</a></p>';
  }
  function mount(host,opts){
    const {project,read,download,transfer}=opts;
    let seats=normalize(read('system')??{}).seats;
    const ui=base.mount(host,{...opts,write:(k,data)=>opts.write(k,{...data,seats:{...seats}})},{
      compute:p=>solve({...p,seats},project.parseDraft(assembly,{...project.defaultInput(assembly),...read('assembly')},'assembly'),
        read('thermal')??{},p.source==='shared'?opts.getCycle():null),
      view,actions:[['shaft','Открыть вал'],['pair','Открыть пару'],['csv','Размеры CSV'],['il','Inventor · iLogic']],
      action:(id,last)=>{
        check(last,'Исправьте ввод.');
        const {input:p,result:r}=last;
        if(id==='csv')return download(['name;value;unit',...r.parameters.map(a=>[a.name,a.value,a.unit].join(';'))].join('\r\n'),'Softneer-Parameters.csv','text/csv');
        if(id==='il')return download(ilogic(r.parameters),'Softneer-Parameters.iLogicVb','text/plain');
        const s=r.states[p.point-1];
        check(s,'Нет такой строки цикла.');
        if(id==='shaft'){
          const shaft=s.shafts.find(a=>a.id===p.shaft);
          check(shaft,'Этот вал не работает в выбранном режиме.');transfer('shaft',shaft.settings);
        }else{
          const mesh=s.meshes.find(a=>a.id===p.pair);
          check(mesh,'Эта пара не работает в выбранном режиме.');transfer('helical',mesh.pair);
        }
      },
      notes:'Геометрия, температура среды, UA и КПД пар берутся из сборки. Масло и дополнительные потери берутся из теплового расчёта. Если КПД уже включает их, обнулите три добавки в тепловом расчёте. Радиальные шариковые опоры подбираются независимо от введённых в сборке C. При отключении ветви реакции и обороты приняты равными нулю. Для частот учитывается инерция сплошных валов и активных венцов, заданные инерции двигателя и каждой нагрузки. Постоянная жёсткость зацепления, жёсткие валы, без демпфирования. Экспорт iLogic создаёт новые параметры SN_ в детали или сборке. При совпадении имён операция отменяется. Сначала проверьте правило на копии модели.'
    });
    const update=e=>{
      const id=e.target.dataset.seat;if(!id)return;
      if(e.target.value)seats[id]=Number(e.target.value);else delete seats[id];
      host.querySelector('form').dispatchEvent(new Event('input'));
      host.querySelector('[data-seat="'+id+'"]')?.focus();
    };
    const reset=e=>{if(e.target.closest('[data-eng=reset]'))seats={};};
    host.addEventListener('change',update);
    host.addEventListener('click',reset,true);
    return {destroy(){host.removeEventListener('change',update);host.removeEventListener('click',reset,true);ui.destroy();}};
  }
  const api={normalize,solve,vibration,ilogic,mount};
  if(node)module.exports=api;else root.SoftneerSystem=api;
})(globalThis);
