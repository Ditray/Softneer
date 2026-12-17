// Nominal geometry only. Series packed as [module, diameter, z, diameter, z, ...].
// See docs/spline-picker.md for editions and limits of each series.
(function(root) {
  'use strict';
  const gost=[
    [0.5,4,6,5,8,6,10,7,12,8,14,9,16,10,18,12,22,14,26,15,28,16,30,17,32,18,34,20,38,22,42,25,48,28,54],
    [0.6,6,8,7,10,8,12,9,13,10,15,12,18,14,22,15,23,16,25,17,27,18,28,20,32,22,35,25,40,28,45,30,48,32,52,35,57,38,62,40,64,42,68,45,74,48,78],
    [0.8,6,6,7,7,8,8,9,10,10,11,12,13,14,16,15,17,16,18,17,20,18,21,20,23,22,26,25,30,28,34,30,36,32,38,35,42,38,46,40,48,42,51,45,55,48,58,50,60,52,64,55,66,58,70,60,74],
    [1,8,6,9,7,10,8,12,10,14,12,15,13,16,14,17,15,18,16,20,18,22,20,25,24,28,26,30,28,32,30,35,34,38,36,40,38,42,40,45,44,48,46,50,48,52,50,55,54,58,56,60,58],
    [1.25,10,6,12,8,14,10,15,10,16,11,17,12,18,13,20,14,22,16,25,18,28,21,30,22,32,24,35,26,38,29,40,30,42,32,45,34,48,37,50,38,52,40,55,42,58,45,60,46,62,48,65,50,68,53,70,54,72,56,75,58,78,60,80,62],
    [1.5,12,6,14,8,15,8,16,9,17,10,18,10,20,12,22,13,25,15,28,17,30,18,32,20,35,22,38,24,40,25,42,26,45,28,48,30,50,32,52,33,55,35,58,37,60,38,62,40,65,42,68,44,70,45,72,46,75,48,78,50,80,52,82,53,85,55,88,57,90,58,92,60,95,62,98,64,100,64,105,68,110,72],
    [2,15,6,16,6,17,7,18,7,20,8,22,9,25,11,28,12,30,13,32,14,35,16,38,18,40,18,42,20,45,21,48,22,50,24,52,24,55,26,58,28,60,28,62,30,65,31,68,32,70,34,72,34,75,36,78,38,80,38,82,40,85,41,88,42,90,44,92,44,95,46,98,48,100,48,105,51,110,54,120,58,130,64,140,68,150,74],
    [2.5,20,6,22,7,25,8,28,10,30,10,32,11,35,12,38,14,40,14,42,15,45,16,48,18,50,18,52,19,55,20,58,22,60,22,62,23,65,24,68,26,70,26,72,27,75,28,78,30,80,30,82,31,85,32,88,34,90,34,92,35,95,36,98,38,100,38,105,40,110,42,120,46,130,50,140,54,150,58],
    [3,22,6,25,7,28,8,30,8,32,9,35,10,38,11,40,12,42,12,45,13,48,14,50,15,52,16,55,17,58,18,60,18,62,19,65,20,68,21,70,22,72,22,75,24,78,24,80,25,82,26,85,27,88,28,90,28,92,29,95,30,98,31,100,32,105,34,110,35,120,38,130,42,140,45,150,48,160,52,170,55,180,58,190,62,200,65,210,69],
    [3.5,45,12,48,12,50,12,52,12,55,14,58,14,60,16,62,16,65,18,68,18,70,18,72,20,75,20,78,21,80,22,82,22,85,24,88,24,90,24,92,25,95,26,98,26,100,28,105,29,110,30,120,34,130,36,140,38,150,42,160,44,170,48,180,50],
    [4,32,6,35,7,38,8,40,8,42,9,45,10,48,10,50,11,52,11,55,12,58,13,60,13,62,14,65,15,68,15,70,16,72,16,75,17,78,18,80,18,82,19,85,20,88,20,90,21,92,22,95,22,98,23,100,24,105,25,110,26,120,28,130,31,140,34,150,36,160,38,170,41,180,44,190,46,200,48,210,51],
    [5,40,6,42,7,45,7,48,8,50,8,52,9,55,9,58,10,60,10,62,11,65,11,68,12,70,12,72,13,75,13,78,14,80,14,82,15,85,15,88,16,90,16,92,17,95,18,98,18,100,18,105,20,110,20,120,22,130,24,140,26,150,28,160,30,170,32,180,34,190,36,200,38,210,40,220,42,240,46,250,48,260,50,280,54,300,58,320,62],
    [6,48,6,50,7,52,7,55,8,58,8,60,8,62,9,65,9,68,10,70,10,72,10,75,11,78,11,80,12,82,12,85,13,88,13,90,13,92,14,95,14,98,15,100,15,105,16,110,17,120,18,130,20,140,22,150,24,160,25,170,27,180,28,190,30,200,32,210,34,220,35,240,38,250,40,260,42,280,45,300,48,320,52,340,55,360,58,380,62,400,65,420,68,440,72,460,75,480,78,500,82],
    [8,70,7,75,8,80,8,85,9,90,10,95,10,100,11,105,12,110,12,120,13,130,15,140,16,150,17,160,18,170,20,180,21,190,22,200,24,210,25,220,26,240,28,250,30,260,31,280,34,300,36,320,38,340,41,360,44,380,46,400,48,420,51,440,54,450,55,460,56,480,58,500,61],
    [10,80,6,85,7,90,7,95,8,100,8,105,9,110,9,120,10,130,11,140,12,150,13,160,14,170,15,180,16,190,17,200,18,210,20,220,20,240,22,250,24,260,24,280,26,300,28,320,30,340,32,360,34,380,36,400,38,420,40,440,42,450,44,460,44,480,46,500,48]
  ];
  const din=[
    [0.5,6,10,7,12,8,14,9,16,10,18,11,20,12,22,13,24,14,26,15,28,16,30,17,32,18,34,19,36,20,38,21,40,22,42,23,44,24,46,25,48,26,50,27,52,28,54,29,56,30,58,31,60,32,62,33,64,34,66,35,68,36,70,37,72,38,74,39,76,40,78],
    [0.6,6,8,7,10,8,12,9,13,10,15,11,17,12,18,13,20,14,22,15,23,16,25,17,27,18,28,19,30,20,32,21,34,22,35,23,37,24,38,25,40,26,42,27,44,28,45,29,47,30,48,31,50,32,52,33,54,34,55,35,57,36,58,37,60,38,62,39,64,40,64,42,68,45,74,47,76,48,78],
    [0.75,6,6,7,8,8,9,9,10,10,12,11,13,12,14,13,16,14,17,15,18,16,20,17,21,18,22,19,24,20,25,21,26,22,28,23,29,24,30,25,32,26,33,27,34,28,36,29,37,30,38,31,40,32,41,33,42,34,44,35,45,36,46,37,48,38,49,39,50,40,52,42,54,45,58,47,60,48,62,50,64,52,68,55,72],
    [0.8,6,6,7,7,8,8,9,10,10,11,11,12,12,13,13,15,14,16,15,17,16,18,17,20,18,21,19,22,20,23,20,24,21,25,22,26,23,27,24,28,25,30,26,31,27,32,28,34,29,35,30,36,31,37,32,38,33,40,34,41,35,42,36,44,37,45,38,46,39,47,40,48,42,51,45,55,47,57,48,58,50,60,52,64,55,66,58,70,60,74],
    [1,8,6,9,7,10,8,11,9,12,10,13,11,14,12,15,13,16,14,17,15,18,16,19,17,20,18,21,19,22,20,23,22,24,22,25,24,26,24,27,26,28,26,29,28,30,28,31,30,32,30,33,32,34,32,35,34,36,34,37,36,38,36,39,38,40,38,42,40,45,44,47,46,48,46,50,48,52,50,55,54,58,56,60,58],
    [1.25,10,6,11,7,12,8,13,9,14,10,15,10,16,11,17,12,18,13,19,14,20,14,21,15,22,16,23,17,24,18,25,18,26,19,27,20,28,21,29,22,30,22,31,23,32,24,33,25,34,26,35,26,36,27,37,28,38,29,39,30,40,30,42,32,45,34,47,36,48,37,50,38,52,40,55,42,58,45,60,46,62,48,65,50,68,53,70,54,72,56,75,58,78,60,80,62],
    [1.5,12,6,13,7,14,8,15,8,16,9,17,10,18,10,19,11,20,12,21,12,22,13,23,14,24,14,25,15,26,16,27,16,28,17,29,18,30,18,31,19,32,20,33,20,34,21,35,22,36,22,37,23,38,24,39,24,40,25,42,26,45,28,47,30,48,30,50,32,52,33,55,35,58,37,60,38,62,40,65,42,68,44,70,45,72,46,75,48,78,50,80,52,82,53,85,55,88,57,90,58,92,60,95,62,98,64,100,64,105,68,110,72],
    [1.75,13,6,14,6,15,7,16,8,17,8,18,9,19,9,20,10,21,10,22,11,23,12,24,12,25,13,26,13,27,14,28,14,29,15,30,16,31,16,32,17,33,17,34,18,35,18,36,19,37,20,38,20,39,21,40,21,42,22,45,24,47,25,48,26,50,27,52,28,55,30,58,32,60,33,62,34,65,36,68,37,70,38,72,40,75,41,78,43,80,44,82,45,85,47,88,49,90,50,92,51,95,53,98,54,100,56,105,58,110,60,110,61,120,66,120,67],
    [2,15,6,16,6,17,7,18,7,20,8,22,9,25,11,28,12,30,13,30,14,32,14,35,16,37,17,38,18,40,18,42,20,45,21,47,22,48,22,50,24,52,24,55,26,58,28,60,28,62,30,65,31,68,32,70,34,72,34,75,36,78,38,80,38,82,40,85,41,88,42,90,44,92,44,95,46,98,48,100,48,105,51,110,54,120,58,130,64,140,68,150,74],
    [2.5,20,6,22,7,25,8,28,10,30,10,32,11,35,12,37,13,38,14,40,14,42,15,45,16,47,17,48,18,50,18,52,19,55,20,58,22,60,22,62,23,65,24,68,26,70,26,72,27,75,28,78,30,80,30,82,31,85,32,88,34,90,34,92,35,95,36,98,38,100,38,105,40,110,42,120,46,130,50,140,54,150,58],
    [3,22,6,25,7,28,8,30,8,32,9,35,10,37,11,38,11,40,12,42,12,45,13,45,14,47,14,48,14,50,15,52,16,55,17,58,18,60,18,62,19,65,20,68,21,70,22,72,22,75,24,78,24,80,25,82,26,85,27,88,28,90,28,92,29,95,30,98,31,100,32,105,34,110,35,120,38,130,42,140,45,150,48,160,52,170,55,180,58,190,62,200,65,210,68,210,69],
    [4,32,6,35,7,37,8,38,8,40,8,42,9,45,10,47,10,48,10,50,11,52,11,55,12,58,13,60,13,60,14,62,14,65,15,68,15,68,16,70,16,72,16,75,17,78,18,80,18,82,19,85,20,88,20,90,21,92,22,95,22,98,23,100,24,105,25,110,26,120,28,130,31,140,34,150,36,160,38,170,41,180,44,190,46,200,48,210,51],
    [5,40,6,42,7,45,7,47,8,48,8,50,9,52,9,55,9,58,10,60,10,62,11,65,11,68,12,70,12,72,13,75,13,75,14,78,14,80,14,82,15,85,15,85,16,88,16,90,16,92,17,95,18,98,18,100,18,105,20,110,20,120,22,130,24,140,26,150,28,160,30,170,32,180,34,190,36,200,38,210,40,220,42,240,46,250,48,260,50,280,54,300,58,320,62],
    [6,48,6,50,7,52,7,55,8,58,8,60,8,62,9,65,9,68,10,70,10,72,10,75,11,78,11,78,12,80,12,82,12,85,13,88,13,90,13,90,14,92,14,95,14,98,15,100,15,105,16,110,17,120,18,130,20,140,22,150,24,160,25,170,27,180,28,190,30,200,32,210,34,220,35,240,38,250,40,260,42,280,45,300,48,320,52,340,55,360,58,380,62,400,65,420,68,440,72,450,74,460,75,480,78,500,82],
    [8,60,6,65,7,70,7,75,8,80,8,85,9,90,10,95,10,100,11,105,12,110,12,120,13,120,14,130,15,140,16,150,17,160,18,170,20,180,21,190,22,200,24,210,25,220,26,240,28,250,30,260,31,280,34,300,36,320,38,340,41,360,44,380,46,400,48,420,51,440,54,450,55,460,56,480,58,500,61],
    [10,80,6,85,7,90,7,95,8,100,8,105,9,110,9,120,10,130,11,130,12,140,12,150,13,150,14,160,14,170,15,170,16,180,16,190,17,190,18,200,18,210,20,220,20,240,22,250,24,260,24,280,26,300,28,320,30,340,32,360,34,380,36,400,38,420,40,440,42,450,44,460,44,480,46,500,48]
  ];
  // Pitch diameter minus minimum hub tip diameter, in 0.01 mm, z = 6…100.
  const isoDepth=[28,32,34,36,38,39,40,41,42,42,43,43,44,44,44,45,45,45,45,45,46,46,46,46,46,46,46,47,47,47,47,47,47,47,47,47,47,47,47,48,48,48,48,48,48,48,48,48,48,48,48,48,48,48,48,48,48,48,48,48,48,48,48,48,48,48,48,48,49,49,49,49,49,49,49,49,49,49,49,49,49,49,49,49,49,49,49,49,49,49,49,49,49,49,49];
  const family={gost:'ГОСТ 6033-80',din:'DIN 5480-1',iso:'ISO 4156-2',ansi:'ANSI B92.1'};
  const section={
    gost:'Таблицы 1 и 2 · центрирование по боковым поверхностям',
    din:'Редакция 2006 · предпочтительные ряды, таблицы 1, 2 и 4',
    iso:'Редакция 2005 · m = 0,5 мм, поля H/h, таблицы 1 и 2',
    ansi:'Parker PC³ · 13T и 14T, класс 5. Высоту взять из чертежа.'
  };
  const labels={D:'Номинальный D',da:'Вершины вала dₐ',d:'Делительный d',db:'Основной dᵦ',Da:'Вершины втулки Dₐ'};
  function item(std,D,m,z,da,Da,x,designation){
    const d=m*z,alpha=30,a=Math.PI/6;
    const s=m*(Math.PI/2+2*x*Math.tan(a));
    const key=[std,D,m,z].join('/');
    return Object.freeze({key,std,D,m,z,d,alpha,db:d*Math.cos(a),da,Da,x,s,
      maxHeight:da==null?null:(da-Da)/2,
      designation:designation||[D,m,z].join(' × ')});
  }
  function expand(name,rows){
    const list=[];
    for(const [m,...pairs] of rows){
      for(let i=0;i<pairs.length;i+=2){
        const D=pairs[i],z=pairs[i+1];
        list.push(item(name,D,m,z,D-.2*m,D-2*m,(D/m-z-1.1)/2));
      }
    }
    return list;
  }
  const catalog=Object.freeze([
    ...expand('gost',gost),...expand('din',din),
    ...isoDepth.map((n,i)=>{
      const z=6+i;
      return item('iso',null,.5,z,.5*z+.5,.5*z-n/100,0,z+' × 0,5 × 30°');
    }),
    item('ansi',null,25.4/16,13,null,null,0,'SAE B · 13T · 16/32 DP'),
    item('ansi',null,25.4/12,14,null,null,0,'SAE C · 14T · 12/24 DP')
  ]);
  const lookup=new Map(catalog.map(v=>[v.key,v]));
  const defaults={std:'gost',ref:'D',diameter:40,tolerance:0,z:null,m:null,T:450,L:32,fraction:.75,limit:120,h:null,
    onlyPassing:false,selected:'gost/40/2/18',sMin:0,sMax:0,eMin:0,eMax:0};
  const optional=new Set(['diameter','z','m','h']);
  const offsets=new Set(['sMin','sMax','eMin','eMax']);
  function normalize(draft={}){
    if(!draft||typeof draft!=='object'||Array.isArray(draft))throw Error('Недопустимый формат подбора шлицев.');
    const data={...defaults};
    for(const key of Object.keys(defaults)){
      if(!Object.hasOwn(draft,key))continue;
      const v=draft[key];
      const valid=key==='std'?Object.hasOwn(family,v):key==='ref'?Object.hasOwn(labels,v):
        key==='selected'?lookup.has(v):key==='onlyPassing'?typeof v==='boolean':
        (optional.has(key)&&v===null)||(Number.isFinite(v)&&Math.abs(v)<=1e9&&
        (offsets.has(key)||(key==='tolerance'?v>=0:v>0))&&(key!=='fraction'||v<=1)&&(key!=='z'||Number.isInteger(v)));
      if(!valid||Array.isArray(v))throw Error('Проверьте размеры и режим. Число зубьев целое, рабочая доля от 0 до 1 без нуля.');
      data[key]=v;
    }
    if(data.sMin>data.sMax||data.eMin>data.eMax)throw Error('Нижнее отклонение больше верхнего.');
    return data;
  }
  function evaluate(v,o){
    const h=o.h??v.maxHeight;
    if(h===null||(v.maxHeight!==null&&h>v.maxHeight+1e-10))return {h:null,p:null,capacity:null,required:null};
    const area=v.d*v.z*o.fraction*h;
    return {h,p:2000*o.T/(area*o.L),capacity:area*o.L*o.limit/2000,required:2000*o.T/(area*o.limit)};
  }
  function search(draft){
    const o=normalize(draft);
    return catalog.filter(v=>v.std===o.std&&(o.z===null||o.z===v.z)&&(o.m===null||Math.abs(o.m-v.m)<.00001)&&
      (o.diameter===null||(v[o.ref]!==null&&Math.abs(v[o.ref]-o.diameter)<=o.tolerance+1e-9)))
      .map(v=>({...v,...evaluate(v,o)}))
      .filter(v=>!o.onlyPassing||(v.p!==null&&v.p<=o.limit))
      .sort((a,b)=>a.d-b.d||a.m-b.m||a.z-b.z);
  }
  function patch(key,draft){
    const o=normalize(draft),v=lookup.get(key);
    if(!v||v.std!==o.std)throw Error('Выберите профиль в таблице.');
    const {h}=evaluate(v,o);
    if(!h)throw Error('Укажите допустимую рабочую высоту.');
    const {m,z,alpha}=v,{T,L,limit,fraction}=o;
    const s=v.s+(o.sMin+o.sMax)/2000,sTol=(o.sMax-o.sMin)/2000;
    const space=v.s+(o.eMin+o.eMax)/2000,eTol=(o.eMax-o.eMin)/2000;
    if(s<=sTol||space<=eTol||Math.max(s+sTol,space+eTol)>=Math.PI*m)throw Error('Пределы размеров выходят за границы шага.');
    return {m,z,alpha,L,h,fraction,T,limit,s,sTol,space,eTol};
  }

  const fmt=(n,d=3)=>n==null?'—':Number(n.toFixed(d)).toLocaleString('ru-RU',{maximumFractionDigits:d});
  const options=obj=>Object.entries(obj).map(([v,s])=>'<option value="'+v+'">'+s+'</option>').join('');
  const input=(key,title,hint='')=>'<label>'+title+'<input autocomplete="off" inputmode="decimal" id="sp-'+key+'" data-sp="'+key+'" placeholder="'+hint+'"></label>';
  function mount(host,{read,write,apply,announce,download}){
    let state,rows=[],current;
    try{state=normalize(read('splinePicker')??{});}catch(e){announce(e.message);state=normalize();}
    host.innerHTML=`<div class="sp-picker">
      <div class="sp-filter panel">
        <label>Стандарт<select id="sp-standard" data-sp="std">${options(family)}</select></label>
        <label>Искать по<select data-sp="ref">${options(labels)}</select></label>
        ${input('diameter','Ø, мм','Любой')}${input('tolerance','Диапазон ±, мм')}
        ${input('m','Модуль, мм','Любой')}${input('z','Зубья z','Любые')}
        <button class="button" data-reset>Сбросить</button>
      </div>
      <div class="sp-columns">
        <section class="panel">
          <div class="sp-top"><strong id="sp-count"></strong><label><input type="checkbox" data-sp="onlyPassing"> В пределах давления</label>
          <button type="button" class="button" data-csv>CSV</button></div>
          <div class="sp-list"><table><thead><tr><th>m, мм</th><th>z</th><th>D</th><th>d</th><th>dₐ</th><th>Dₐ</th><th>p, МПа</th></tr></thead><tbody id="sp-results"></tbody></table></div>
          <div id="sp-note"></div>
        </section>
        <section class="panel sp-card">
          <div class="sp-fields">
            ${input('T','Момент, Н·м')}${input('L','Длина, мм')}${input('fraction','Доля η')}
            ${input('limit','[p], МПа')}${input('h','Высота, мм','Из геометрии')}
          </div>
          <div id="sp-info"></div>
          <details><summary>Предельные отклонения, мкм</summary>
          <div class="sp-fields">${input('sMin','Вал, нижнее')}${input('sMax','Вал, верхнее')}${input('eMin','Втулка, нижнее')}${input('eMax','Втулка, верхнее')}</div>
          <p>Введите знаковые отклонения от теоретического размера по чертежу. При изменении размера отклонения сбрасываются.</p></details>
          <div id="sp-warning" role="status"></div>
          <button type="button" class="button primary" id="sp-apply">Передать в расчёт</button>
        </section>
      </div>
      <details class="sp-method"><summary>Условия подбора и обозначения</summary>
      <p>Все диаметры и модуль в мм. D — номинальный диаметр ГОСТ или базовый диаметр DIN, d = mz — делительный. Строка ГОСТ или DIN записана как D × m × z. Профиль 30°. Для ISO показаны предельные dₐ max и Dₐ min. Тире означает, что данных нет. Для ANSI задайте рабочую высоту по чертежу.</p>
      <p>Оценка среднего давления p = 2000T / (dzηLh). При пустой высоте используется геометрический максимум (dₐ − Dₐ)/2. Фаски, радиусы и перекос уменьшают действительную площадь. Уточните h, долю участия η и допускаемое давление по условиям работы. Результат не подтверждает ресурс, прочность вала или посадку.</p>
      <p>Стандартные поля допусков не назначаются. Теоретические толщина и ширина на делительной окружности равны. Задайте их отклонения перед проверкой зазора.</p></details>
    </div>`;
    const el=sel=>host.querySelector(sel),fields=[...host.querySelectorAll('[data-sp]')];
    const field=key=>el('[data-sp="'+key+'"]');
    function fill(){
      for(const f of fields){
        const k=f.dataset.sp;
        if(f.type==='checkbox')f.checked=state[k];
        else f.value=state[k]??'';
      }
    }
    function clearFit(){for(const k of offsets)field(k).value=0;}
    function show(){
      const v=current;
      el('#sp-apply').disabled=true;
      el('#sp-warning').textContent='';
      if(!v){el('#sp-info').textContent='Нет совпадений. Проверьте критерии поиска.';return;}
      el('#sp-info').innerHTML=`<strong>${v.designation}</strong>
        <dl>${[['Делительный d',fmt(v.d,5)+' мм'],['Основной dᵦ',fmt(v.db,5)+' мм'],['Смещение x',fmt(v.x,5)],
        ['Толщина s = e',fmt(v.s,5)+' мм'],['Рабочая высота',fmt(v.h)+' мм'],['Давление',fmt(v.p)+' МПа'],
        ['Предел по давлению',fmt(v.capacity)+' Н·м'],['Мин. длина',fmt(v.required)+' мм']].map(([name,value])=>'<dt>'+name+'</dt><dd>'+value+'</dd>').join('')}</dl>`;
      try{
        patch(v.key,state);
        const zero=[...offsets].every(k=>state[k]===0);
        el('#sp-warning').textContent=(v.p>state.limit?'Давление превышено. ':'')+
          (zero?'Номинальные размеры. Поля допуска не заданы.':'Зазор '+fmt(state.eMin-state.sMax)+' … '+fmt(state.eMax-state.sMin)+' мкм.');
        el('#sp-apply').disabled=false;
      }catch(e){el('#sp-warning').textContent=e.message;}
    }
    function refresh(key){
      const o={...state};
      if(key)o.selected=key;
      for(const f of fields){
        const k=f.dataset.sp;
        o[k]=f.type==='checkbox'?f.checked:f.tagName==='SELECT'?f.value:
          f.value.trim()?Number(f.value.trim().replace(',','.')):null;
      }
      field('h').placeholder=o.std==='ansi'?'Обязательно':'Из геометрии';
      field('tolerance').disabled=o.diameter===null;
      const list=el('#sp-results');
      try{
        rows=search(o);
        current=rows.find(v=>v.key===o.selected)||rows[0];
        if(!current||current.key!==state.selected){
          clearFit();for(const k of offsets)o[k]=0;
        }
        if(current)o.selected=current.key;
        state=normalize(o);
        write('splinePicker',state);
      }catch(e){
        current=null;rows=[];show();list.innerHTML='';
        el('#sp-count').textContent='Ошибка ввода';
        el('#sp-warning').textContent=e.message;
        el('[data-csv]').disabled=true;
        return;
      }
      el('[data-csv]').disabled=!rows.length;
      el('#sp-count').textContent='Найдено '+rows.length;
      el('#sp-note').textContent=section[state.std]+(state.std==='gost'?' · m = 3,5 по возможности исключить':'');
      list.innerHTML=rows.map(v=>`<tr data-key="${v.key}" aria-selected="${v===current}">
        <td><button type="button" aria-label="Выбрать ${v.designation}">${fmt(v.m,5)}</button></td><td>${v.z}</td>
        <td>${fmt(v.D)}</td><td>${fmt(v.d)}</td><td>${fmt(v.da)}</td><td>${fmt(v.Da)}</td>
        <td class="${v.p>state.limit?'sp-high':''}">${fmt(v.p,1)}</td></tr>`).join('');
      show();
    }
    function change(e){
      if(!e.target.dataset.sp)return;
      if(e.target.dataset.sp==='std'){
        field('ref').value=['ansi','iso'].includes(e.target.value)?'d':'D';
        for(const k of ['m','diameter','z','h'])field(k).value='';
        field('onlyPassing').checked=false;
      }
      refresh();
    }
    function click(e){
      const row=e.target.closest('[data-key]');
      if(row){refresh(row.dataset.key);return;}
      if(e.target.closest('[data-reset]')){state=normalize();fill();refresh();return;}
      if(e.target.closest('#sp-apply')&&current){
        apply(patch(current.key,state));
        announce('Переданы размеры '+family[current.std]+' · '+current.designation+'. Проверьте рабочую высоту и допуски.');
      }
      if(e.target.closest('[data-csv]')){
        const text=rows.map(v=>[family[v.std],v.designation,v.m,v.z,v.D,v.d,v.da,v.Da,v.h,v.p,v.required,v.capacity]
          .map(k=>typeof k==='number'?String(+k.toFixed(7)).replace('.',','):k).join(';'));
        download('\ufeffСтандарт;Размер;m;z;D;d;da;Da;h;p_MPa;L_min_mm;T_limit_Nm\r\n'+text.join('\r\n'),'splines.csv','text/csv');
      }
    }
    function inputChanged(e){if(e.target.tagName==='INPUT'&&e.target.type!=='checkbox')change(e);}
    function choiceChanged(e){if(e.target.tagName==='SELECT'||e.target.type==='checkbox')change(e);}
    fill();refresh();
    host.addEventListener('input',inputChanged);
    host.addEventListener('change',choiceChanged);
    host.addEventListener('click',click);
    return {destroy(){
      host.removeEventListener('input',inputChanged);host.removeEventListener('change',choiceChanged);host.removeEventListener('click',click);
    }};
  }
  const api={catalog,normalize,search,patch,mount};
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.SoftneerSplinePicker=api;
})(globalThis);
