(function(root){
  'use strict';
  const url='https://www.ntnglobal.com/en/products/catalog/pdf/2203E_b02.pdf';
  // NTN 2203E. Open deep groove ball bearings. mm, kN, rpm.
  const catalog=[
    [6002,32,9,6.2,2.84,0.199,13.9,22000,26000],
    [6003,35,10,7.55,3.35,0.243,13.6,20000,24000],
    [6004,42,12,10.4,5.05,0.355,13.9,18000,21000],
    [6005,47,12,11.2,5.85,0.38,14.5,15000,18000],
    [6006,55,13,14.7,8.3,0.65,14.8,13000,15000],
    [6007,62,14,17.7,10.3,0.805,14.8,12000,14000],
    [6008,68,15,18.6,11.5,0.89,15.2,10000,12000],
    [6009,75,16,23.2,15.1,1.16,15.3,9200,11000],
    [6010,80,16,24.2,16.6,1.24,15.5,8400,9800],
    [6011,90,18,31.5,21.2,1.62,15.3,7700,9000],
    [6012,95,18,32.5,23.2,1.73,15.6,7000,8300],
    [6013,100,18,34,25.2,1.83,15.8,6500,7700],
    [6014,110,20,42,31,2.3,15.6,6100,7100],
    [6015,115,20,44,33.5,2.44,15.8,5700,6700],
    [6016,125,22,53,40,2.91,15.6,5300,6200],
    [6017,130,22,55,43,3,15.8,5000,5900],
    [6018,140,24,64.5,49.5,3.45,15.6,4700,5600],
    [6019,145,24,67,54,3.55,15.8,4500,5300],
    [6201,32,10,6.75,2.75,0.214,12.7,22000,26000],
    [6202,35,11,8.6,3.6,0.279,12.7,19000,23000],
    [6203,40,12,10.6,4.6,0.355,12.8,18000,21000],
    [6204,47,14,14.2,6.65,0.505,13.2,16000,18000],
    [6205,52,15,15.5,7.85,0.55,13.9,13000,15000],
    [6206,62,16,21.6,11.3,0.795,13.8,11000,13000],
    [6207,72,17,28.4,15.3,1.09,13.8,9800,11000],
    [6208,80,18,32.5,17.8,1.24,14,8700,10000],
    [6209,85,19,36,20.4,1.6,14.1,7800,9200],
    [6210,90,20,39,23.2,1.82,14.4,7100,8300],
    [6211,100,21,48,29.2,2.29,14.3,6400,7600],
    [6212,110,22,58,36,2.83,14.3,6000,7000],
    [6213,120,23,63.5,40,3.15,14.4,5500,5600],
    [6214,125,24,69,44,3.45,14.5,5100,6000],
    [6215,130,25,73.5,49.5,3.8,14.7,4800,5600],
    [6216,140,26,80.5,53,3.95,14.6,4500,5300],
    [6217,150,28,92,64,4.6,14.7,4200,5000],
    [6218,160,30,106,71.5,5,14.5,4000,4700],
    [6219,170,32,121,82,5.55,14.4,3700,4400],
    [6301,37,12,10.8,4.2,0.325,11.1,20000,24000],
    [6302,42,13,12.7,5.45,0.425,12.3,17000,21000],
    [6303,47,14,15,6.55,0.51,12.2,16000,19000],
    [6304,52,15,17.6,7.9,0.615,12.4,14000,17000],
    [6305,62,17,23.5,10.9,0.855,12.6,12000,14000],
    [6306,72,19,29.5,15,1.14,13.3,10000,12000],
    [6307,80,21,37,19.1,1.47,13.1,8800,10000],
    [6308,90,23,45,24,1.83,13.2,7800,9200],
    [6309,100,25,58.5,32,2.5,13.1,7000,8200],
    [6310,110,27,68.5,38.5,2.99,13.2,6400,7500],
    [6311,120,29,79.5,45,3.5,13.2,5800,6800],
    [6312,130,31,90.5,52,4.1,13.2,5400,6300],
    [6313,140,33,103,60,4.6,13.2,4900,5800],
    [6314,150,35,115,68,5.1,13.2,4600,5400],
    [6315,160,37,126,77,5.55,13.2,4300,5000],
    [6316,170,39,136,86.5,6.05,13.3,4000,4700],
    [6317,180,41,147,97,6.55,13.3,3800,4500],
    [6318,190,43,158,107,7.1,13.3,3600,4200],
    [6319,200,45,169,119,7.65,13.3,3300,3900],
    [6403,62,17,25.2,10.8,0.84,11.1,14000,16000],
    [6404,72,19,31.5,13.9,1.09,11.4,12000,14000],
    [6405,80,21,38.5,17.5,1.36,11.6,10000,12000],
    [6406,90,23,48,23.9,1.86,12.3,8800,10000],
    [6407,100,25,61,31,2.43,12.3,7800,9100],
    [6408,110,27,70.5,36.5,2.85,12.3,7000,8200],
    [6409,120,29,85.5,45,3.5,12.1,6300,7400],
    [6410,130,31,92,49.5,3.85,12.5,5700,6700],
    [6411,140,33,98.5,54,4.2,12.7,5200,6100],
    [6412,150,35,113,64.5,4.9,12.6,4800,5700],
    [6413,160,37,123,72.5,5.35,12.7,4400,5200],
    [6414,180,42,142,89.5,6.25,12.7,4100,4800],
    [6415,190,45,152,99,6.7,12.7,3800,4500],
    [6416,200,48,181,125,8.2,12.3,3600,4200]
  ].map(([code,D,B,C,C0,Cu,f0,grease,oil])=>{
    const bore=code%100,d=bore<4?[10,12,15,17][bore]:bore*5;
    return Object.freeze({id:String(code),d,D,B,C,C0,Cu,f0,grease,oil,url});
  });
  const defaults={diameter:35,maxD:80,maxB:21,fr:2,fa:.3,rpm:1500,target:20000,safety:1.5,
    lubricant:'grease',selected:'',cycle:false};
  const factors=[[.172,.19,2.3],[.345,.22,1.99],[.689,.26,1.71],[1.03,.28,1.55],
    [1.38,.30,1.45],[2.07,.34,1.31],[3.45,.38,1.15],[5.17,.42,1.04],[6.89,.44,1]];
  function check(condition,message){if(!condition)throw Error(message);}
  function normalize(draft){
    check(draft&&typeof draft==='object'&&!Array.isArray(draft),'Неверный формат подбора опоры.');
    const data={...defaults};
    for(const key of Object.keys(data)){
      if(!Object.hasOwn(draft,key))continue;
      const val=draft[key];
      check(typeof val===typeof data[key],'Проверьте параметры опоры.');
      if(typeof val==='number'){
        const min=['maxD','maxB','rpm','fr','fa'].includes(key)?0:1e-8;
        check(Number.isFinite(val)&&val>=min&&val<=1e9,'Проверьте размеры, нагрузки и требуемый ресурс. Отрицательные значения недопустимы.');
      }
      data[key]=val;
    }
    check(['grease','oil'].includes(data.lubricant),'Неизвестный вид смазки.');
    check(!data.selected||catalog.some(p=>p.id===data.selected&&p.d===data.diameter),'Нет такой опоры на указанную шейку в каталоге.');
    return data;
  }
  function fromShaft(draft,{diameter,rpm,fr}){
    return normalize({...draft,diameter,fr:Math.abs(fr),fa:0,rpm:Math.abs(rpm),cycle:false,selected:''});
  }
  // NTN table, f0*Fa/C0. For a smaller positive argument use first row.
  function equivalent(part,radial,axial){
    const fr=Math.abs(radial),fa=Math.abs(axial),q=part.f0*fa/part.C0;
    const P0=Math.max(fr,.6*fr+.5*fa);
    if(q>6.89+1e-10)return {P0,P:null};
    const i=Math.max(1,factors.findIndex(r=>r[0]>=Math.min(q,6.89)));
    const lo=factors[i-1],hi=factors[i],t=Math.max(0,(q-lo[0])/(hi[0]-lo[0]));
    const e=lo[1]+(hi[1]-lo[1])*t,combined=fa>fr*e;
    const X=combined?.56:1,Y=combined?lo[2]+(hi[2]-lo[2])*t:0;
    return {P0,P:X*fr+Y*fa,X,Y,e};
  }
  function calculate(draft,cycle){
    const p=normalize(draft);
    const rows=p.cycle?cycle:[{percent:100,rpm:p.rpm,fr:p.fr,fa:p.fa}];
    check(Array.isArray(rows)&&rows.length>0,'Сначала задайте цикл проекта.');
    const cases=rows.map(({percent,rpm,fr,fa})=>{
      check([percent,rpm,fr,fa].every(v=>Number.isFinite(v)&&Math.abs(v)<=1e9)&&percent>0,'В каждом режиме нужны доля времени, обороты и обе нагрузки опоры.');
      return {percent,rpm:Math.abs(rpm),fr:Math.abs(fr),fa:Math.abs(fa)};
    });
    const sum=cases.reduce((a,r)=>a+r.percent,0);
    check(Math.abs(sum-100)<.001,'Сумма долей времени должна составлять 100 %.');
    const rpm=cases.reduce((a,r)=>a+r.rpm*r.percent/sum,0);
    const peak=cases.reduce((a,r)=>Math.max(a,r.rpm),0);
    return catalog.filter(b=>b.d===p.diameter).map(b=>{
      let p0=0,p3=0,invalid=false;
      const modes=cases.map(r=>{
        const eq=equivalent(b,r.fr,r.fa);
        p0=Math.max(p0,eq.P0);
        if(r.rpm&&eq.P==null)invalid=true;
        else if(r.rpm)p3+=r.percent/sum*r.rpm*eq.P**3;
        return {...r,...eq};
      });
      const load=!invalid&&rpm>0?Math.cbrt(p3/rpm):null;
      const hours=!invalid&&p3>0?1e6*b.C**3/(60*p3):null;
      const staticRatio=p0?b.C0/p0:null;
      const limit=b[p.lubricant],reasons=[];
      if(p.maxD&&b.D>p.maxD)reasons.push('Диаметр D');
      if(p.maxB&&b.B>p.maxB)reasons.push('Ширина B');
      if(peak>limit)reasons.push('Обороты');
      if(staticRatio!=null&&staticRatio<p.safety)reasons.push('Статика');
      if(invalid)reasons.push('Вне таблицы X, Y');
      else if(hours===null)reasons.push(rpm?'Нет нагрузки при вращении':'Нет вращения');
      else if(hours<p.target)reasons.push('Ресурс');
      return {...b,load,rpm,hours,staticRatio,p0,limit,reasons,modes,ok:!reasons.length};
    }).sort((a,b)=>Number(b.ok)-Number(a.ok)||a.D-b.D||a.B-b.B);
  }
  const n=(v,d=2)=>v==null?'—':v.toLocaleString('ru-RU',{maximumFractionDigits:d});
  const field=(key,label,unit,hint)=>`<label title="${hint}">${label}<span><input id="bp-${key}" inputmode="decimal" data-bp="${key}"><small>${unit}</small></span></label>`;
  function mount(host,{read,write,getCycle,apply,download,announce}){
    let p;
    try{p=normalize(read('bearingPicker')??defaults);}catch(e){announce(e.message);p=normalize(defaults);}
    const bores=[...new Set(catalog.map(b=>b.d))].sort((a,b)=>a-b);
    host.innerHTML=`<div class="bp">
      <section class="panel bp-controls">
        <h2>Ограничения опоры</h2>
        <div class="bp-fields">
          ${field('diameter','Шейка d','мм','Посадочный диаметр внутреннего кольца')}
          ${field('maxD','До D','мм','Наружный диаметр. 0 снимает ограничение')}
          ${field('maxB','До B','мм','Ширина кольца. 0 снимает ограничение')}
        </div>
        <datalist id="bp-bores">${bores.map(d=>'<option value="'+d+'"></option>').join('')}</datalist>
        <small>Для D и B ноль снимает ограничение</small>
        <div class="bp-row"><button class="button" id="bp-single">Один режим</button><button class="button" id="bp-cycle">Цикл проекта</button></div>
        <div class="bp-fields" id="bp-load">
          ${field('fr','Радиальная Fᵣ','кН','Радиальная сила на одну опору')}
          ${field('fa','Осевая Fₐ','кН','Часть осевой силы, переданная этой опоре')}
          ${field('rpm','Обороты','об/мин','Частота вращения внутреннего кольца')}
        </div>
        <div class="bp-fields bp-two">
          ${field('target','Ресурс L₁₀h','ч','Минимальная базовая долговечность при надёжности 90 %')}
          ${field('safety','Запас s₀','', 'Минимальное отношение C₀ к пиковому P₀')}
        </div>
        <label>Смазка для проверки оборотов<select id="bp-lubricant"><option value="grease">Пластичная</option><option value="oil">Масло</option></select></label>
        <button id="bp-reset" class="button">Вернуть пример</button>
      </section>
      <section class="bp-results">
        <div class="panel"><div class="bp-head"><h2>NTN · радиальные шариковые</h2><button class="button" id="bp-csv">CSV</button></div>
        <div id="bp-count" role="status"></div><div class="bp-scroll" id="bp-table"></div></div>
        <div class="panel bp-detail">
          <div class="bp-head"><select aria-label="Обозначение подшипника" id="bp-model"><option value="">Выбрать по обозначению</option>${catalog.map(b=>'<option value="'+b.id+'">'+b.id+' · '+b.d+' × '+b.D+' × '+b.B+' мм</option>').join('')}</select>
          <button class="button primary" id="bp-apply">Передать в расчёт L₁₀</button></div>
          <div id="bp-card"></div>
        </div>
        <details class="panel"><summary>Условия подбора и источник · NTN 2203E</summary>
          <p>Открытые однорядные подшипники. Задайте силы именно на эту опору. При вращении внутреннего кольца P = XFᵣ + YFₐ. Коэффициенты линейно интерполируются по f₀Fₐ/C₀. Ниже 0,172 берётся первая строка, выше 6,89 оценка ресурса недоступна.</p>
          <p>Статика учитывает остановки. P₀ = max(Fᵣ, 0,6Fᵣ + 0,5Fₐ). Для ресурса нагрузки взвешены по абсолютному числу оборотов. Средняя скорость относится ко всему циклу, включая простой.</p>
          <p>Проверяются габариты, каталожный предел оборотов, запас s₀ и базовый ресурс L₁₀h. Проверки минимальной нагрузки, допустимой осевой силы, рабочих зазоров, загрязнения и нагрева выполняйте отдельно. <a target="_blank" rel="noopener noreferrer" href="${url}">Каталог NTN 2203E</a></p>
        </details>
      </section>
    </div>`;
    const el=key=>host.querySelector('#bp-'+key);
    el('diameter').setAttribute('list','bp-bores');
    let results=[],chosen;
    function fields(){
      for(const field of host.querySelectorAll('[data-bp]'))field.value=String(p[field.dataset.bp]).replace('.',',');
      el('lubricant').value=p.lubricant;
    }
    function draw(){
      el('single').setAttribute('aria-pressed',String(!p.cycle));
      el('cycle').setAttribute('aria-pressed',String(p.cycle));
      el('load').hidden=p.cycle;
      results=[];chosen=null;
      el('apply').disabled=el('csv').disabled=true;
      el('card').innerHTML=el('table').innerHTML='';el('model').value='';
      try{
        const raw={...p,lubricant:el('lubricant').value};
        for(const f of host.querySelectorAll('[data-bp]')){
          const s=f.value.trim().replace(',','.');
          if(p.cycle&&f.closest('#bp-load'))continue;
          check(/^(\d+\.?\d*|\.\d+)$/.test(s),'Введите численные значения без знака.');
          raw[f.dataset.bp]=Number(s);
        }
        if(raw.diameter!==p.diameter)raw.selected='';
        p=normalize(raw);
        results=calculate(p,p.cycle?getCycle():null);
        write('bearingPicker',p);
      }catch(e){el('count').textContent=e.message;return;}
      if(!results.length){
        el('count').textContent='Для d = '+n(p.diameter)+' мм в этой выборке нет изделий. Доступны шейки '+bores.join(', ')+' мм.';
        return;
      }
      el('csv').disabled=false;
      chosen=results.find(b=>b.id===p.selected)||results[0];
      el('model').value=chosen.id;
      el('count').textContent='По заданным критериям подходят '+results.filter(b=>b.ok).length+' из '+results.length+' · по возрастанию D · в каталоге '+catalog.length;
      el('table').innerHTML=`<table><thead><tr><th>Марка</th><th>D × B, мм</th><th>C / C₀, кН</th><th>n пред.</th><th>s₀</th><th>L₁₀h, ч</th><th>Проверка</th></tr></thead><tbody>${results.map(b=>`<tr class="${chosen===b?'bp-picked':''}"><td><button data-bp-choice="${b.id}">${b.id}</button></td><td>${b.D} × ${b.B}</td><td>${n(b.C)} / ${n(b.C0)}</td><td>${n(b.limit)}</td><td>${n(b.staticRatio)}</td><td>${n(b.hours,0)}</td><td class="${b.ok?'bp-good':'bp-out'}">${b.ok?'Проходит':b.reasons.join(', ')}</td></tr>`).join('')}</tbody></table>`;
      const b=chosen;
      el('apply').disabled=!b.hours;
      el('card').innerHTML=`<div class="bp-meta">NTN ${b.id} · Pэкв ${n(b.load,3)} кН · nср ${n(b.rpm)} об/мин · P₀ max ${n(b.p0,3)} кН</div>
        <div class="bp-scroll"><table><thead><tr><th>Время, %</th><th>|n|, об/мин</th><th>Fᵣ, кН</th><th>Fₐ, кН</th><th>e</th><th>X</th><th>Y</th><th>P, кН</th><th>P₀, кН</th></tr></thead><tbody>${b.modes.map(t=>'<tr>'+[t.percent,t.rpm,t.fr,t.fa,t.e,t.X,t.Y,t.P,t.P0].map(v=>'<td>'+n(v,3)+'</td>').join('')+'</tr>').join('')}</tbody></table></div>
        <p>${b.ok?'Предварительный отбор пройден.':'Не проходит по критериям «'+b.reasons.join(', ')+'».'} Смазка определяет только предел оборотов. В расчёт L₁₀ передаются C, эквивалентная нагрузка и средние обороты.</p>`;
    }
    const root=host.querySelector('.bp');
    root.oninput=e=>{if(e.target.dataset.bp)draw();};
    el('lubricant').onchange=draw;
    el('model').onchange=e=>{
      const b=catalog.find(item=>item.id===e.target.value);
      if(!b){p.selected='';draw();return;}
      p.diameter=b.d;p.selected=b.id;el('diameter').value=b.d;draw();
    };
    el('table').onclick=e=>{
      const id=e.target.dataset.bpChoice;
      if(id){p.selected=id;draw();}
    };
    el('single').onclick=()=>{p.cycle=false;draw();};
    el('cycle').onclick=()=>{p.cycle=true;draw();};
    el('reset').onclick=()=>{p=normalize(defaults);fields();draw();};
    el('apply').onclick=()=>{
      if(!chosen?.hours)return;
      p.selected=chosen.id;write('bearingPicker',p);
      apply({type:'ball',dynamic:chosen.C,load:chosen.load,rpm:chosen.rpm,target:p.target});
    };
    el('csv').onclick=()=>{
      const rows=results.map(b=>['NTN',b.id,b.d,b.D,b.B,b.C,b.C0,b.limit,b.load,b.rpm,b.staticRatio,b.hours,b.reasons.join(', ')||'Проходит']);
      const body=rows.map(row=>row.map(v=>typeof v==='number'?String(v).replace('.',','):v).join(';')).join('\r\n');
      download('\ufeffМарка;Код;d мм;D мм;B мм;C кН;C0 кН;n пред об/мин;P кН;n ср об/мин;s0;L10h ч;Критерии\r\n'+body,'bearings-NTN.csv','text/csv');
    };
    fields();draw();
    return {destroy(){root.remove();}};
  }
  const api={catalog,normalize,defaults,calculate,equivalent,fromShaft,mount};
  if(typeof module==='object')module.exports=api;
  else root.SoftneerBearingPicker=api;
})(globalThis);
