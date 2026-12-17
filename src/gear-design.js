// External cylindrical gears. All dimensions in mm, torques in N·m.
(function(root){
  'use strict';
  const drive=typeof module==='object'?require('./drivetrain'):root.SoftneerDrivetrain;
  const pi=Math.PI,rad=pi/180;
  const preferred=[.5,.6,.8,1,1.25,1.5,2,2.5,3,4,5,6,8,10,12,16,20,25,32,40,50];
  const fields={
    power:['Мощность, кВт',12,.001,100000],rpm:['Вход, об/мин',1450,.1,1e6],
    target:['Отношение u',3,1,20],tolerance:['Допуск u, ± %',1,0,15],
    centerMin:['a от, мм',60,1,1e4],centerMax:['a до, мм',155,1,1e4],
    widthMin:['b от, мм',15,.1,5000],widthMax:['b до, мм',40,.1,5000],
    angle:['Угол αₙ, °',20,15,30],overlap:['Мин. ε сумм.',1.4,1,20],
    sh:['Мин. S_H',1.15,.1,10],sf:['Мин. S_F',1.4,.1,10],hours:['Ресурс, ч',20000,1,1e8],
    density:['Плотность, кг/м³',7850,1,30000],
    moduleMin:['mₙ от',1.5,.5,50],moduleMax:['mₙ до',5,.5,50],
    zMin:['z₁ от',18,8,300],zMax:['z₁ до',40,8,300],widthStep:['Шаг b, мм',5,.01,5000],
    helixMin:['β от, °',0,-45,45],helixMax:['β до, °',20,-45,45],helixStep:['Шаг β, °',10,.01,90],
    x1Min:['x₁ от',0,-1,1.5],x1Max:['x₁ до',.4,-1,1.5],x1Step:['Шаг x₁',.2,.001,2.5],
    x2Min:['x₂ от',-.2,-1,1.5],x2Max:['x₂ до',.2,-1,1.5],x2Step:['Шаг x₂',.2,.001,2.5],
    k:['Нагрузка K',1.4,1,100],zone:['Z, √МПа',440,.1,1e4],form:['Изгиб Y',4.2,.1,100],
    contact:['σH,ref, МПа',1100,1,10000],root:['σF,ref, МПа',380,1,10000],
    nh:['N_H,ref',50000000,1,1e15],nf:['N_F,ref',3000000,1,1e15],
    mh:['Наклон m_H',12,1,20],mf:['Наклон m_F',6,1,20]
  };
  function check(valid,message){if(!valid)throw new RangeError(message);}
  function normalize(raw={}){
    check(raw&&typeof raw==='object'&&!Array.isArray(raw),'Проверьте параметры подбора передач.');
    const {mode='rough',useCycle=false}=raw;
    check(['rough','fine'].includes(mode)&&typeof useCycle==='boolean','Проверьте режим подбора передачи.');
    const p={mode,useCycle};
    for(const [key,[name,fallback,min,max]] of Object.entries(fields)){
      let value=Object.hasOwn(raw,key)?raw[key]:fallback;
      if(typeof value==='string'&&value.length<=50&&/^[+-]?(?:\d+(?:[.,]\d*)?|[.,]\d+)(?:[eE][+-]?\d+)?$/.test(value.trim()))value=Number(value.trim().replace(',','.'));
      check(Number.isFinite(value)&&value>=min&&value<=max,name+' — допустимый диапазон '+min+'…'+max+'.');
      p[key]=value;
    }
    check(Number.isInteger(p.zMin)&&Number.isInteger(p.zMax),'Число зубьев должно быть целым.');
    for(const name of ['center','width','module','z','helix','x1','x2']){
      check(p[name+'Min']<=p[name+'Max'],'Проверьте границы «'+fields[name+'Min'][0]+'» и «'+fields[name+'Max'][0]+'».');
    }
    return p;
  }
  function loadCase(p,cycle){
    const rows=p.useCycle?cycle:[{torque:30000*p.power/(pi*p.rpm),percent:100,rpm:p.rpm}];
    check(Array.isArray(rows)&&rows.length>0,'Сначала задайте общий цикл или отключите его.');
    let peak=0,rate=0,total=0,maxRpm=0,negative=false;
    for(const {torque,rpm,percent} of rows){
      check([torque,rpm,percent].every(Number.isFinite)&&percent>=0&&percent<=100&&Math.abs(torque)<=1e7&&Math.abs(rpm)<=1e6,'Проверьте момент, обороты и доли времени общего цикла.');
      if(!percent)continue;
      if(Math.abs(torque)>peak){peak=Math.abs(torque);rate=Math.abs(rpm);}
      maxRpm=Math.max(maxRpm,Math.abs(rpm));
      total+=percent;
      if(torque<0||rpm<0)negative=true;
    }
    check(Math.abs(total-100)<1e-5,'Сумма долей времени цикла должна быть 100 %.');
    check(peak>0,'Задайте ненулевой момент.');
    // For a fixed geometry σH ∝ √T, σF ∝ T. Factor the mode sums
    // out of the variant loop. At standstill the peak still matters.
    let nh=0,nf=0;
    for(const {rpm,torque,percent} of rows){
      const cycles=60*Math.abs(rpm)*percent/100;
      nh+=cycles*(Math.abs(torque)/peak)**(p.mh/2);
      nf+=cycles*(Math.abs(torque)/peak)**p.mf;
    }
    check(nh>0&&nf>0,'Нет вращения под нагрузкой. Для неподвижного соединения нужна статическая проверка.');
    return {peak,rate,maxRpm,nh,nf,negative,count:rows.length};
  }

  function range(a,b,step){
    const n=Math.floor((b-a)/step+1e-9);
    check(n<=100,'Больше 101 значения по одной оси. Увеличьте шаг.');
    return Array.from({length:n+1},(_,i)=>+(a+i*step).toFixed(10));
  }
  function axes(p){
    const fine=p.mode==='fine',fixed=p.centerMin===p.centerMax;
    const steps=key=>range(p[key+'Min'],p[key+'Max'],p[key+'Step']);
    const modules=fine&&p.moduleMin===p.moduleMax?[p.moduleMin]:
      preferred.filter(m=>!fine||m>=p.moduleMin&&m<=p.moduleMax);
    check(modules.length,'В диапазоне нет модулей из ряда. Укажите одинаковые границы для своего модуля.');
    const betas=fine?steps('helix'):[0,15,25];
    const x1=fine?steps('x1'):[0,.25];
    const x2=fixed?[0]:fine?steps('x2'):[-.25,0,.25];
    const widths=fine?steps('width'):null;
    const sets=modules.map(m=>({m,widths:widths||[...new Set([p.widthMin,8*m,10*m,12*m,p.widthMax]
      .filter(b=>b>=p.widthMin&&b<=p.widthMax))]}));
    const pairs=[];
    for(let i=fine?p.zMin:14;i<=(fine?p.zMax:55);i++){
      const lo=Math.max(i,Math.ceil(i*p.target*(1-p.tolerance/100)-1e-9));
      const hi=Math.min(1000,Math.floor(i*p.target*(1+p.tolerance/100)+1e-9));
      for(let j=lo;j<=hi;j++)pairs.push([i,j]);
    }
    check(pairs.length>0,'Нет пары зубьев с заданным отношением. Расширьте допуск или диапазон z₁.');
    // a >= sum(base radii) >= mn (z1 + z2) cos(αn)/2, for any β.
    // Discard immediately impossible sets before allocating full combinations.
    let count=0;
    for(const set of sets){
      set.pairs=pairs.filter(([a,b])=>set.m*(a+b)*Math.cos(p.angle*rad)/2<p.centerMax);
      count+=set.pairs.length*betas.length*x1.length*x2.length*set.widths.length;
      check(count<=120000,'Сетка содержит больше 120 000 сочетаний. Сузьте диапазоны или увеличьте шаг.');
    }
    check(count>0,'Основные окружности не помещаются между заданными осями. Уменьшите модуль или увеличьте a.');
    return {sets,pairs,betas,x1,x2,fixed,count};
  }

  function shiftSum(m,z,angle,beta,a){
    const tangent=Math.tan(angle*rad),c=Math.cos(beta*rad),at=Math.atan(tangent/c);
    const cosW=m*z*Math.cos(at)/(2*c*a);
    if(cosW>=1)return NaN;
    const aw=Math.acos(cosW);
    return (Math.tan(aw)-aw-Math.tan(at)+at)*z/(2*tangent);
  }
  function examine(p,load,input){
    const {angle,module:m,z1,z2,x1,x2,width:b,helix}=input;
    const undercut=Math.sin(angle*rad)**2/(2*Math.cos(helix*rad)**3);
    if(x1<1-z1*undercut||x2<1-z2*undercut)return 'undercut';
    let g;
    try{g=drive.helicalPair(input);}catch(e){if(e instanceof RangeError)return 'profile';throw e;}
    if(g.center<p.centerMin-1e-6||g.center>p.centerMax+1e-6)return 'center';
    const eps=g.contact+g.faceContact;
    if(g.contact<1||eps<p.overlap)return 'overlap';
    const line=g.center*Math.sin(g.workingAngle*rad);
    const tip=h=>Math.sqrt(h.tip**2-h.base**2);
    const l1=tip(g.pinion),l2=tip(g.wheel);
    if(g.warnings.length||Math.max(l1,l2)>=line)return 'profile';
    // Tangential surface speeds in the transverse plane at both ends of mesh.
    const u=g.ratio;
    const slip=(a,b)=>Math.abs(a-b/u)/Math.min(a,b/u);
    const sliding=Math.max(slip(l1,line-l1),slip(line-l2,l2));
    const d=2*g.pinion.radius;
    const mass=pi*b*p.density*(g.pinion.tip**2+g.wheel.tip**2)*1e-9;
    const sigmaH=p.zone*Math.sqrt(g.ftReference*p.k*(1+1/u)/(b*d));
    const sigmaF=p.form*g.ftReference*p.k/(b*m);
    const sh=p.contact/sigmaH,sf=p.root/sigmaF;
    if(sh<p.sh||sf<p.sf)return 'strength';
    const life=Math.min(p.nh*sh**p.mh/load.nh,p.nf*sf**p.mf/load.nf);
    if(life<p.hours)return 'life';
    return {input,mass,sliding,sh,sf,life,eps,u,a:g.center,error:Math.abs(u/p.target-1)*100,
      margin:Math.min(sh/p.sh,sf/p.sf),speed:pi*d*load.maxRpm/60000};
  }

  // Minimize blank mass and maximize the limiting relative safety.
  function pareto(rows){
    let best=-Infinity,previous;
    for(const r of rows.slice().sort((a,b)=>a.mass-b.mass||b.margin-a.margin)){
      r.pareto=r.margin>best||Boolean(previous?.pareto&&previous.mass===r.mass&&previous.margin===r.margin);
      best=Math.max(best,r.margin);previous=r;
    }
    return rows.filter(r=>r.pareto);
  }
  function createSearch(raw,cycle){
    const p=normalize(raw),load=loadCase(p,cycle);
    const {sets,betas,x1,x2,fixed,count}=axes(p);
    const candidates=[],rejected={center:0,undercut:0,profile:0,overlap:0,strength:0,life:0};
    function* iterate(){
      for(const {m,widths,pairs} of sets)for(const [z1,z2] of pairs)for(const helix of betas){
        const sum=fixed?shiftSum(m,z1+z2,p.angle,helix,p.centerMin):0;
        for(const first of x1)for(const second of x2)for(const width of widths){
          let last=fixed?sum-first:second;
          const lo=p.mode==='fine'?p.x2Min:-1,hi=p.mode==='fine'?p.x2Max:1.5;
          if(last>=lo-1e-9&&last<=hi+1e-9){
            last=Math.max(lo,Math.min(hi,last));
            const input={module:m,z1,z2,width,helix,angle:p.angle,x1:first,x2:last,torque:load.peak,rpm:load.rate};
            const result=examine(p,load,input);
            if(typeof result==='string')rejected[result]++;
            else candidates.push({...result,id:candidates.length});
          }else rejected.center++;
          yield;
        }
      }
      const frontier=pareto(candidates);
      return {p,load,candidates,rejected,frontier,count};
    }
    return {iterator:iterate(),count};
  }
  function search(raw,cycle){
    const {iterator}=createSearch(raw,cycle);
    let next;
    do{next=iterator.next();}while(!next.done);
    return next.value;
  }

  function refine(p,q){
    // Seed a compact grid on the selected coarse solution, preserving the
    // ratio, strength and installation requirements of the original request.
    const k=preferred.indexOf(q.module);
    const d=Math.min(5,q.width-p.widthMin,p.widthMax-q.width);
    const b=d>.01?d:0;
    return normalize({...p,mode:'fine',
      moduleMin:preferred[k-1]??q.module,moduleMax:preferred[k+1]??q.module,
      widthMin:q.width-b,widthMax:q.width+b,widthStep:b||1,
      zMin:Math.max(q.z1-3,8),zMax:Math.min(q.z1+3,300),
      helixMin:q.helix-5,helixMax:q.helix+5,helixStep:5,
      x1Min:q.x1-.1,x1Max:q.x1+.1,x1Step:.1,
      x2Min:Math.max(-1,q.x2-.1),x2Max:Math.min(1.5,q.x2+.1),x2Step:.1});
  }

  const fmt=(v,d=2)=>Number(v.toFixed(d)).toLocaleString('ru-RU',{maximumFractionDigits:d});
  const explanations={
    centerMin:'При равных границах a рассчитывается x₂ по условию монтажа.',
    centerMax:'Рабочее межосевое расстояние после смещений.',
    tolerance:'Допустимая относительная ошибка z₂/z₁ к заданному u.',
    density:'Одна плотность обоих сплошных цилиндров по диаметрам вершин.',
    overlap:'Торцовое перекрытие должно быть не меньше единицы.',
    zMin:'Числа зубьев колеса определяются из отношения и допуска.',
    k:'Общий множитель расчётной силы для контакта и изгиба.',
    zone:'Произведение поправок контакта и коэффициента упругости.',
    form:'Совместное влияние формы, концентрации и наклона на изгиб.',
    sh:'Сравнение σH,ref с контактным напряжением на пике момента.',
    sf:'Сравнение σF,ref с напряжением изгиба на пике момента.',
    contact:'Контактное напряжение на опорном числе циклов N_H,ref.',
    root:'Напряжение изгиба на опорном числе циклов N_F,ref.',
    x2Step:'При фиксированном a шаг x₂ не используется. Действуют только границы.'
  };
  const causes={center:'Межосевое или x₂',undercut:'Подрезание',profile:'Профиль или интерференция',
    overlap:'Перекрытие',strength:'Пиковые запасы',life:'Ресурс'};
  const sorts={mass:'Масса ↑',sliding:'Скольжение ↑',a:'Межосевое ↑',error:'Ошибка u ↑',margin:'Запас ↓',life:'Ресурс ↓',eps:'Перекрытие ↓'};
  const makeFields=keys=>keys.split(' ').map(key=>{
    const [label]=fields[key],tip=explanations[key]||label;
    return '<label title="'+tip+'">'+label+'<input autocomplete="off" data-gd="'+key+'" inputmode="decimal"></label>';
  }).join('');
  function template(){
    return `<form class="gd-box">
      <div class="gd-bar">
        <select id="gd-mode" aria-label="Режим подбора"><option value="rough">Предварительный подбор</option><option value="fine">Уточнение геометрии</option></select>
        <label><input id="gd-cycle" type="checkbox"> Общий цикл</label>
        <button class="button primary" type="submit" id="gd-run">Подобрать</button>
        <button class="button" type="button" id="gd-reset">Сбросить</button>
        <output id="gd-progress" aria-live="polite"></output>
      </div>
      <div class="gd-layout">
        <div class="gd-params">
          <section><h3>Техническое задание</h3>
            <div class="gd-fields">${makeFields('power rpm target tolerance centerMin centerMax widthMin widthMax angle overlap sh sf hours density')}</div>
            <p>Для постоянного межосевого расстояния задайте равные границы a. Смещение x₂ определится по условию монтажа.</p>
          </section>
          <section id="gd-fine" hidden><h3>Сетка поиска</h3>
            <div class="gd-fields">${makeFields('moduleMin moduleMax zMin zMax widthStep')}</div>
            <div class="gd-fields gd-triplet">${makeFields('helixMin helixMax helixStep x1Min x1Max x1Step x2Min x2Max x2Step')}</div>
            <p>Одинаковые границы фиксируют параметр. Для mₙ используются модули из ряда. При фиксированном a действует диапазон x₂ без шага.</p>
          </section>
          <details><summary>Прочность и усталость</summary>
            <p>Примерные данные для обеих деталей. Замените их значениями для материала и технологии изготовления.</p>
            <div class="gd-fields">${makeFields('k zone form contact root nh nf mh mf')}</div>
          </details>
        </div>
        <div class="gd-output">
          <div id="gd-load"></div>
          <div role="status" id="gd-status"></div>
          <div id="gd-view" hidden>
            <div class="gd-bar"><strong>Масса и запас</strong>
              <select id="gd-sort" aria-label="Сортировка">${Object.entries(sorts).map(([v,s])=>'<option value="'+v+'">'+s+'</option>').join('')}</select>
              <label title="Нет варианта с меньшей массой при таком же или большем запасе либо с большим запасом при той же массе"><input type="checkbox" id="gd-frontier"> Только Парето</label>
            </div>
            <svg id="gd-chart" viewBox="0 0 640 190" role="img" aria-label="Масса заготовок и минимальный относительный запас"></svg>
            <div id="gd-selected"></div>
            <div class="gd-bar"><button id="gd-apply" type="button" class="button primary">Открыть пару</button>
              <button id="gd-refine" type="button" class="button" title="Перейти к уточнению вблизи выбранного решения">Уточнить</button>
              <button id="gd-csv" type="button" class="button">CSV вариантов</button>
              <button type="button" class="button" id="gd-prev" aria-label="Предыдущая страница">←</button>
              <small id="gd-pager"></small>
              <button type="button" class="button" id="gd-next" aria-label="Следующая страница">→</button>
            </div>
            <div class="gd-table"><table id="gd-results"><thead><tr>
              <th>№</th><th>mₙ</th><th>z₁ / z₂</th><th>a, мм</th><th>β, °</th><th>b, мм</th><th>кг</th><th>S_H</th><th>S_F</th><th>Скольж.</th>
            </tr></thead><tbody></tbody></table></div>
          </div>
          <div id="gd-reasons"></div>
          <details><summary>Как сравниваются варианты</summary>
            <p>Внешняя пара с параллельными осями и рейкой 1 / 1,25. Предварительный поиск перебирает z₁ от 14 до 55, β = 0°, 15° и 25°, x₁ = 0 или 0,25 и x₂ = −0,25, 0 или 0,25. Ширина берётся по границам и по 8, 10 и 12 модулям в их пределах. Уточнение открывает пользовательскую сетку.</p>
            <p>На пике Fₜ = 2000|T|/d₁, σH = Z√[K Fₜ(1 + 1/u)/(b d₁)], σF = Y K Fₜ/(b mₙ). Запасы равны отношениям σref/σ. По вертикали отложен меньший из запасов, делённых на требуемые. Бирюзовые точки показывают границу Парето. Масса относится к сплошным заготовкам по диаметрам вершин. Скольжение — наибольшее абсолютное удельное в торцовом сечении на концах линии зацепления.</p>
            <p>Повреждение за час суммируется по режимам как 60 |n| × доля времени × (σ/σref)ᵐ / Nref. Ресурс ограничен худшим из двух механизмов усталости. Одинаковые пределы обоих колёс, без предела неограниченной долговечности. Учитывается весь цикл на одной паре. Для отключаемой ступени нужен её собственный цикл.</p>
          </details>
        </div>
      </div>
    </form>`;
  }
  function chart(result,current){
    const {candidates,frontier}=result;
    let low=Infinity,high=0,top=1;
    for(const c of candidates){low=Math.min(low,c.mass);high=Math.max(high,c.mass);top=Math.max(top,c.margin);}
    top=Math.max(1.01,top);
    const x=v=>52+562*(high===low ? .5 : (v-low)/(high-low));
    const y=v=>154-132*(v-1)/(top-1);
    const dots=(rows,max,cls)=>rows.filter((_,i)=>i%Math.ceil(rows.length/max)===0)
      .map(r=>'<circle data-variant="'+r.id+'" class="'+cls+'" cx="'+x(r.mass)+'" cy="'+y(r.margin)+'" r="3"><title>№ '+(r.id+1)+' · '+fmt(r.mass)+' кг · '+fmt(r.margin,3)+'</title></circle>').join('');
    let svg='';
    for(let i=0;i<5;i++){
      const v=1+i*(top-1)/4;
      svg+='<path d="M52 '+y(v)+' H614" stroke="#dce4ec"/><text x="44" text-anchor="end" y="'+(y(v)+4)+'">'+fmt(v,3)+'</text>';
      if(high!==low||i===0){
        const m=low+i*(high-low)/4;
        svg+='<text x="'+x(m)+'" y="175" text-anchor="middle">'+fmt(m)+'</text>';
      }
    }
    return svg+'<text x="52" y="12">Относительный запас</text><text x="614" y="12" text-anchor="end">Масса заготовок, кг</text>'+
      dots(candidates,430,'gd-dot')+dots(frontier,250,'gd-best')+
      '<circle class="gd-current" cx="'+x(current.mass)+'" cy="'+y(current.margin)+'" r="5"/>';
  }
  function csv(rows){
    const entries=['№;Парето;m_n, мм;z1;z2;β, °;α_n, °;x1;x2;b, мм;a, мм;u;Ошибка u, %;ε;кг;Скольжение;S_H;S_F;Ресурс, ч;Пик, Н·м;n пика, об/мин'];
    for(const {id,pareto,input:q,mass,sliding,sh,sf,life,a,u,error,eps} of rows){
      entries.push([id+1,+pareto,q.module,q.z1,q.z2,q.helix,q.angle,q.x1,q.x2,q.width,a,u,error,eps,mass,sliding,sh,sf,life,q.torque,q.rpm]
        .map(n=>String(+n.toPrecision(12)).replace('.',',')).join(';'));
    }
    return '\ufeff'+entries.join('\r\n')+'\r\n';
  }
  function mount(host,{read,write,getCycle,apply,download,announce}){
    host.innerHTML=template();
    const box=host.querySelector('.gd-box'),$=id=>box.querySelector('#gd-'+id);
    const field=key=>box.querySelector('[data-gd="'+key+'"]');
    let active=false,runId=0,result,rows=[],page=0,current;
    const size=12;
    function settings(){
      $('fine').hidden=$('mode').value!=='fine';
      field('power').disabled=field('rpm').disabled=$('cycle').checked;
    }
    function fill(p){
      $('mode').value=p.mode;$('cycle').checked=p.useCycle;
      for(const key in fields)field(key).value=p[key];
      settings();
    }
    function cancel(){
      runId++;active=false;$('run').textContent='Подобрать';
      $('progress').value='';
    }
    function invalidate(){
      cancel();result=null;current=null;rows=[];
      $('view').hidden=true;$('load').textContent='';$('reasons').textContent='';
      $('status').textContent='Параметры изменены. Запустите подбор.';
      settings();
    }
    function table(){
      const start=page*size;
      $('results').tBodies[0].innerHTML=rows.slice(start,start+size).map(c=>{
        const q=c.input;
        return '<tr data-variant="'+c.id+'" class="'+(c===current?'gd-active':'')+'"><td><button type="button" title="Выбрать вариант '+(c.id+1)+'">'+(c.id+1)+(c.pareto?' ◆':'')+'</button></td>'+
          [q.module,q.z1+' / '+q.z2,fmt(c.a),q.helix,q.width,fmt(c.mass),fmt(c.sh),fmt(c.sf),fmt(c.sliding)].map(n=>'<td>'+n+'</td>').join('')+'</tr>';
      }).join('');
      $('prev').disabled=!page;$('next').disabled=start+size>=rows.length;
      $('pager').textContent=(start+1)+'–'+Math.min(start+size,rows.length)+' из '+rows.length;
    }
    function select(c){
      current=c;
      page=Math.floor(rows.indexOf(c)/size);
      $('chart').innerHTML=chart(result,c);
      const q=c.input;
      $('selected').innerHTML='<b>№ '+(c.id+1)+'　'+q.z1+' / '+q.z2+' зубьев</b>　u = '+fmt(c.u,4)+'　Δu = '+fmt(c.error,3)+' %'+
        '<br>mₙ = '+q.module+' мм　b = '+q.width+' мм　a = '+fmt(c.a,3)+' мм　β = '+q.helix+'°　x₁ = '+fmt(q.x1,4)+'　x₂ = '+fmt(q.x2,4)+
        '<br>ε = '+fmt(c.eps,3)+'　v ≤ '+fmt(c.speed)+' м/с　S_H = '+fmt(c.sh)+'　S_F = '+fmt(c.sf)+'　Ресурс ≈ '+(c.life>1e8?'свыше 10⁸':fmt(c.life,0))+' ч';
      table();
    }
    function sort(){
      const key=$('sort').value;
      const sign=['eps','margin','life'].includes(key)?-1:1;
      rows=($('frontier').checked?result.frontier:result.candidates).slice().sort((a,b)=>sign*(a[key]-b[key])||a.error-b.error||a.mass-b.mass);
      select(rows[0]);
    }
    function show(data){
      result=data;
      const {load,candidates,frontier,rejected,count}=data;
      $('load').textContent=load.count+' реж. · Пик '+fmt(load.peak)+' Н·м при '+fmt(load.rate)+' об/мин. Предварительная оценка по заданным коэффициентам. Проверьте материал и прочность по ISO 6336.'+
        (load.negative?' Использованы модули момента и частоты. Усталость противоположных сторон при реверсе требует отдельной проверки.':'');
      $('status').textContent='Проверено '+count+' · подходят '+candidates.length+' · Парето '+frontier.length;
      $('refine').hidden=data.p.mode==='fine';
      $('reasons').textContent=candidates.length<count?'Первая причина исключения по каждому варианту. '+Object.keys(causes).filter(k=>rejected[k]).map(k=>causes[k]+' — '+rejected[k]).join(' · '):'Все варианты прошли отбор.';
      if(!candidates.length){$('status').textContent+=' · Вариантов нет. Проверьте границы и условия прочности.';return;}
      $('view').hidden=false;
      sort();
    }
    function start(){
      invalidate();
      const session=runId;
      try{
        const raw={mode:$('mode').value,useCycle:$('cycle').checked};
        for(const key in fields)raw[key]=field(key).value;
        const p=normalize(raw);
        write('gearDesign',p);
        const {iterator,count}=createSearch(p,p.useCycle?getCycle():null);
        active=true;$('run').textContent='Остановить';$('status').textContent='Подбор геометрии…';
        let n=0;
        function batch(){
          if(session!==runId)return;
          try{
            const begin=performance.now();
            do{
              for(let i=0;i<256;i++){
                const next=iterator.next();
                if(next.done){cancel();show(next.value);return;}
                n++;
              }
            }while(performance.now()-begin<12);
            $('progress').value=Math.floor(n*100/count)+' %';
            setTimeout(batch,0);
          }catch(e){cancel();$('status').textContent=e.message;}
        }
        batch();
      }catch(e){$('status').textContent=e.message;}
    }
    box.onsubmit=e=>{e.preventDefault();if(active){cancel();$('status').textContent='Подбор остановлен.';}else start();};
    box.oninput=e=>{if(e.target.dataset.gd||e.target===$('mode')||e.target===$('cycle'))invalidate();};
    $('mode').onchange=$('cycle').onchange=invalidate;
    $('reset').onclick=()=>{fill(normalize());start();};
    $('sort').onchange=$('frontier').onchange=sort;
    $('prev').onclick=()=>{page--;table();};
    $('next').onclick=()=>{page++;table();};
    $('apply').onclick=()=>{if(current)apply({...current.input});};
    $('refine').onclick=()=>{if(current){fill(refine(result.p,current.input));start();}};
    $('csv').onclick=()=>{if(rows.length)download(csv(rows),'gear-design.csv','text/csv');};
    box.onclick=e=>{
      const target=e.target.closest('[data-variant]');
      if(target&&result){
        const c=result.candidates[Number(target.dataset.variant)];
        if(!rows.includes(c)){$('frontier').checked=false;sort();}
        select(c);
      }
    };
    try{fill(normalize(read('gearDesign')??{}));}catch(e){announce(e.message);fill(normalize());}
    start();
    return {destroy:cancel};
  }
  const api={mount,normalize,search,pareto,refine,csv};
  if(typeof module==='object')module.exports=api;
  else root.SoftneerGearDesign=api;
})(globalThis);
