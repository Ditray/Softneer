(function(root){
  'use strict';
  const node=typeof module==='object';
  const {num,table,metrics,check,form}=node?require('./engineering'):root.SoftneerEngineering;
  const bearings=node?require('./bearing-picker'):root.SoftneerBearingPicker;
  const duty=node?require('./duty'):root.SoftneerDuty;
  const oils={68:[8.8,.88,101],100:[11.2,.88,97],150:[14.7,.89,97],220:[19,.89,97],320:[24.1,.90,97],460:[30.6,.90,96],680:[39.2,.91,90]};
  const steel={'42CrMo4':'42CrMo4 · улучшение','20MnCr5':'20MnCr5 · цементация'};
  const base=form('thermal',{
    'Масло и режим':{
      vg:['Mobilgear 600 XP','150',Object.fromEntries(Object.keys(oils).map(v=>[v,'ISO VG '+v]))],
      source:['Источник нагрузки','single',{single:'Постоянный режим',cycle:'Сохранённый цикл'}],
      torque:['Момент, Н·м',120,0,1e6],rpm:['Частота, об/мин',1500,0,1e5],
      ambient:['Среда, °C',25,0,100],ua:['UA, Вт/К',22,.01,1e5]
    },
    'Калибровка потерь':{
      mesh:['Зацепления, %',2,0,100],seal:['Уплотнения, Вт',35,0,1e5],
      rolling:['Опоры, Вт',90,0,1e5],churn:['Масло, Вт',130,0,1e5],
      ref:['Опорные об/мин',1500,1,1e5],nuRef:['ν опорная, мм²/с',50,1,1e5]
    },
    'Контроль опоры и вала':{
      material:['Материал вала','42CrMo4',steel],length:['Длина, мм',300,1,1e5],dm:['Средний Ø, мм',53.5,1,5000],
      gap:['Зазор до сборки, мкм',25,0,1000],fit:['От посадки, мкм',6,0,1000],
      dt:['Разность колец, К',7,-100,100],race:['Ø дорожки, мм',60,1,5000]
    },
    'Ресурс одной опоры':{
      hours:['L₁₀h, ч (0 — нет)',0,0,1e15],factor:['aISO (0 — нет)',0,0,50],
      reliability:['Надёжность','90',{'90':'90 %','95':'95 %','99':'99 %'}]
    }
  });
  function viscosity(vg,t){
    const y=v=>Math.log(Math.log(v+.7));
    const k=Math.log((t+273.15)/313.15)/Math.log(373.15/313.15);
    return Math.exp(Math.exp(y(+vg)+k*(y(oils[vg][0])-y(+vg))))-.7;
  }
  function reference(n,dm){
    return n>0?(n<1000?45000*n**(-.83):4500/Math.sqrt(n))/Math.sqrt(dm):null;
  }
  function solve(raw,cycle){
    const p=base.normalize(raw);
    const rows=p.source==='cycle'?duty.normalize(cycle):[{...p,percent:100}];
    const power=rows.reduce((v,r)=>v+r.percent/100*Math.abs(r.torque*r.rpm)*Math.PI/30,0);
    function balance(t){
      const nu=viscosity(p.vg,t);
      const loss=[power*p.mesh/100,0,0,0];
      for(const row of rows){
        const f=row.percent/100,n=Math.abs(row.rpm)/p.ref;
        loss[1]+=f*p.seal*n;
        loss[2]+=f*p.rolling*n*(n*nu/p.nuRef)**(2/3);
        loss[3]+=f*p.churn*n*n*nu/p.nuRef;
      }
      const heat=loss.reduce((a,b)=>a+b),out=p.ua*(t-p.ambient);
      return {t,nu,heat,out,error:heat-out,loss};
    }
    let lo=p.ambient,hi=150,r=balance(hi);
    check(r.error<=0,'До 150 °C равновесия нет. Проверьте охлаждение и коэффициенты потерь.');
    let steps=0;
    while(steps++<60){
      r=balance((lo+hi)/2);
      if(Math.abs(r.error)<1e-6)break;
      if(r.error>0)lo=r.t;else hi=r.t;
    }
    check(Math.abs(r.error)<1e-5,'Тепловой баланс не сошёлся.');
    const modes=rows.map(({rpm,percent})=>{
      const need=reference(Math.abs(rpm),p.dm);
      return {rpm,percent,need,kappa:need?r.nu/need:null};
    });
    const running=modes.filter(v=>v.need);
    return {...r,steps,modes,power,adjusted:p.hours&&p.factor&&p.source==='single'?p.hours*p.factor*({'90':1,'95':.64,'99':.25})[p.reliability]:null,efficiency:power>0&&r.heat<=power?100*(1-r.heat/power):null,
      growth:p.length*12e-6*(r.t-20),workingGap:p.gap-p.fit-.0125*p.race*p.dt,
      kappa:running.length?Math.min(...running.map(v=>v.kappa)):null};
  }
  function view(r,p){
    const oil=oils[p.vg];
    return metrics([['Масло, °C',num(r.t,2)],['ν, мм²/с',num(r.nu,2)],['Потери, Вт',num(r.heat,1)],['КПД, %',num(r.efficiency,2)]])+
      (r.t<40||r.t>100?'<p class="eng-warn">Вязкость вне 40–100 °C получена экстраполяцией. Проверьте рабочий диапазон масла.</p>':'')+
      (r.efficiency==null?'<p class="eng-warn">Недостаточная мощность для заданных потерь. КПД не определён.</p>':'')+
      '<h2>Баланс мощности</h2>'+r.loss.map((v,i)=>'<div class="heat-bar"><span>'+['Зацепления','Уплотнения','Опоры','Перемешивание'][i]+'</span><meter min="0" max="'+Math.max(1,r.heat)+'" value="'+v+'"></meter>'+num(v,1)+' Вт</div>').join('')+
      '<p>Отвод '+num(r.out,2)+' Вт · невязка '+num(Math.abs(r.error),7)+' Вт · итераций '+r.steps+'</p>'+
      '<h2>Mobilgear 600 XP '+p.vg+'</h2>'+
      table(['ν₄₀','ν₁₀₀','ρ₁₅,₆, кг/л','Индекс вязкости'],[[p.vg,num(oil[0]),num(oil[1]),oil[2]]])+
      '<h2>Контроль вязкости и зазора</h2>'+
      table(['Время, %','n, об/мин','ν₁, мм²/с','κ = ν/ν₁'],r.modes.map(v=>[v.percent,v.rpm,num(v.need),num(v.kappa)]))+
      metrics([['Мин. κ',num(r.kappa)],['Рабочий зазор, мкм',num(r.workingGap,2)],['Удлинение вала, мм',num(r.growth,4)]])+
      (r.workingGap<=0?'<p class="eng-warn">Зазор выбран. Проверьте преднатяг, посадку и температуры колец.</p>':'')+
      (r.kappa!=null&&r.kappa<1?'<p class="eng-warn">Расчётная вязкость ниже опорной хотя бы в одном режиме.</p>':'')+
      '<p>Скорректированный ресурс, ч · <b>'+num(r.adjusted,1)+'</b> · только для одного режима с заданным aISO. Определите его для выбранных условий смазывания и загрязнения по данным опоры.</p>'+
      '<h2>'+steel[p.material]+'</h2><p>E = 210 ГПа · G = 80 ГПа · ρ = 7800 кг/м³ · α = 12 мкм/(м·К). Температура вала принята равной температуре масла, база 20 °C.</p>';
  }
  function mount(host,o){
    return base.mount(host,o,{
      compute:p=>solve(p,p.source==='cycle'?o.getCycle():null),view,
      actions:[['bearing','Ø и обороты из подбора'],['shaft','Передать E в расчёт вала']],
      action:(a,last,set)=>{
        if(a==='shaft'){o.transfer('shaft',{young:210});return;}
        const d=o.read('bearingPicker');
        check(d,'Сначала выберите подшипник.');
        const b=bearings.calculate(d,d.cycle?o.getCycle():null).find((b,i)=>d.selected?b.id===d.selected:i===0);
        check(b,'Нет выбранной опоры.');
        set({dm:(b.d+b.D)/2,rpm:b.rpm,hours:b.hours||0,factor:0,source:d.cycle?'cycle':'single'});
        o.announce('Переданы обороты и средний диаметр. Проверьте момент, размер дорожки и зазор.');
      },
      notes:'<p>Предварительная стационарная модель. Доли потерь задаются по измерениям. Для r = |n|/n₀ и v = ν/ν₀ потери уплотнений масштабируются как r, опор как r·(rv)²ᐟ³, перемешивания как r²v. Потери в зацеплении пропорциональны модулю входной мощности. Нулевые обороты не создают потерь. Значения по умолчанию иллюстративные.</p><p>Для баланса усредняется мощность по времени. Интерполяция ln ln(ν + 0,7) по ln T в K. Зазор уменьшается на введённое снижение от посадки и 12,5·10⁻⁶ Dдорожки ΔT. Введите разность температур внутреннего и наружного колец. κ не является коэффициентом ресурса.</p>'
    });
  }
  const api={mount,normalize:base.normalize,solve,viscosity,reference,oils};
  if(node)module.exports=api;else root.SoftneerThermal=api;
})(globalThis);
