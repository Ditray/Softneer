(function(root){
  'use strict';
  const {normalize,compile,label,presets}=root.SoftneerMechanism;
  const types={fixed:'Опора',hinge:'Шарнир',slider:'Ползун'};
  const tools={pick:'Выбор',...types,bar:'Звено'};
  const icons={
    pick:'M4 3l14 10-7 1-4 6Z',fixed:'M11 4L4 16h14ZM2 19h18',
    hinge:'M11 4a7 7 0 1 1-.01 0M11 10a1 1 0 1 1-.01 0',
    slider:'M2 4h18M2 18h18M5 7h12v8H5ZM10 11h2',
    bar:'M3 14l11-11a3.54 3.54 0 0 1 5 5L8 19a3.54 3.54 0 0 1-5-5ZM5 16h1M16 5h1'
  };
  const names={rocker:'Четырёхзвенник',crank:'Кривошип и ползун',arm:'Манипулятор · 2 оси',rod:'Свободное звено',brace:'Жёсткая схема',empty:'Новая схема'};
  const number=n=>String(Number(n.toFixed(3))).replace('.',',');
  const btn=(id,text,hint=text)=>`<button type="button" class="button" data-kin="${id}" title="${hint}" aria-label="${hint}">${text}</button>`;
  const options=(items,active)=>Object.entries(items).map(([v,s])=>`<option value="${v}" ${String(active)===v?'selected':''}>${s}</option>`).join('');
  const toggle=(id,title,checked=true)=>`<label><input type="checkbox" id="kn-${id}" ${checked?'checked':''}>${title}</label>`;
  function markup(){
    return `<div class="page calc-page kn-page">
      <div class="calc-title"><h1>Конструктор кинематических схем</h1>
        <a class="button" href="#motion/crank">Кривошип · 3D</a>${btn('help','Справка · F1')}</div>
      <div class="kn-tools panel">
        <select id="kn-template" aria-label="Загрузить схему"><option value="">Примеры схем</option>${options(names)}</select>
        ${Object.entries(tools).map(([key,title])=>`<button class="button" data-mode="${key}"><svg width="18" height="18" viewBox="0 0 22 22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="${icons[key]}"/></svg>${title}</button>`).join('')}
        ${btn('undo','↶','Отменить · Ctrl+Z')}${btn('redo','↷','Вернуть · Ctrl+Y')}${btn('clear','Очистить')}
      </div>
      <div class="kn-grid">
        <section class="panel kn-stage">
          <div class="kn-board">
            <svg id="kn-svg" role="img" aria-label="Кинематическая схема в плоскости XY"></svg>
            <div class="kn-legend"><span>Вход</span><span>Скорости</span><span>След</span></div>
            <div class="kn-zoom">${btn('minus','−','Уменьшить')}${btn('fit','Вписать')}${btn('plus','+','Увеличить')}</div>
          </div>
          <div class="kn-message" id="kn-message" role="status"></div>
          <div class="kn-options">${toggle('snap','Шаг 5 мм',false)}${toggle('dims','Длины')}${toggle('vectors','Скорости')}${toggle('trace','След')}
            ${btn('csv','CSV','Сохранить след точки в CSV')}</div>
          <div class="kn-control">
            <div class="kn-row">${btn('play','▶ Пуск')}${btn('dir','⇄','Изменить направление')}${btn('reset','В начало','Вернуть исходное положение')}
              <label>Темп <select id="kn-rate">${options({15:'15',30:'30',60:'60',90:'90'},30)}</select> <span id="kn-unit"></span></label>
            </div>
            <div class="kn-row"><select id="kn-drive" aria-label="Независимая координата"></select>
              <input id="kn-range" type="range" min="-360" max="360" step="any" aria-label="Положение привода">
              <output id="kn-value" for="kn-range"></output>
            </div>
          </div>
        </section>
        <aside class="kn-side">
          <section class="panel"><h2>Подвижность <b>ТММ</b></h2><div id="kn-stats"></div></section>
          <section class="panel"><h2>Исходная геометрия <b>мм</b></h2><div id="kn-inspect"></div></section>
          <section class="panel"><h2>Наблюдение <select id="kn-track" aria-label="Наблюдаемая точка"></select></h2>
            <div id="kn-readout"></div></section>
        </aside>
      </div>
      <dialog id="kn-help"><h2>Как исследовать движение</h2>
        <p>Выберите «Манипулятор». Сдвиньте ползунок φ AB, затем переключитесь на φ BC. Это два независимых абсолютных угла звеньев к оси X. При изменении одного остальные сохраняются. Положительное вращение идёт против часовой стрелки.</p>
        <p>Для своей схемы выберите «Очистить». Установите опоры, шарниры или ползуны щелчками по полю. Ползун движется по прямой через исходную точку под заданным углом к X. Инструментом «Звено» соедините две точки. Пересечение линий само по себе шарнира не создаёт.</p>
        <p>Нажмите «В начало» после движения. «Выбор» позволяет менять исходную геометрию перетаскиванием или числами. Изменение длины сдвигает второй конец и меняет смежные длины. Для движения с постоянными длинами используйте привод под схемой. Колесо меняет масштаб, перетаскивание фона сдвигает вид. Esc отменяет выбор инструмента, Delete удаляет элемент, Ctrl+Z возвращает правку.</p>
        <p><b>W = 3n − 2(R + P)</b> по Чебышёву для плоских механизмов с низшими парами. n — стержни и ползуны без стойки, R — вращательные, P — поступательные пары. В общем шарнире k звеньев дают k − 1 пар с учётом стойки или ползуна. Отдельные точки без звеньев исключены.</p>
        <p><b>Мгновенная подвижность</b> равна числу координат за вычетом ранга матрицы производных длин. Зависимые связи или особое положение могут дать расхождение с W. Стрелки показывают допустимые мгновенные скорости с общим масштабом в каждом кадре. Δs — ход по направляющей, Δx и Δy — смещения от исходного положения.</p>
        <p>Пуск меняет выбранную координату с постоянной скоростью. У границы хода расчёт останавливается на последнем найденном положении. След хранит до 2000 положений. Ctrl+S сохраняет исходную схему в проект. Расчёт кинематический, без сил, упоров, трения и проверки столкновений.</p>${btn('close','Закрыть')}
      </dialog>
    </div>`;
  }

  function mount(main,{saved,save,announce,download,fromCrank}){
    main.innerHTML=markup();
    const page=main.querySelector('.kn-page');
    const $=key=>page.querySelector('#kn-'+key);
    const button=id=>page.querySelector('[data-kin="'+id+'"]');
    const svg=$('svg'),view=root.SoftneerKinematicView.create(svg);
    const undo=[],redo=[];
    let model,sys,state,mode='pick',selection,start,cursor,drag,frame,last,drive=0,sign=1,trace=[],track;
    const rate=()=>sign*Number($('rate').value);
    const active=()=>sys.drives[drive];
    const message=(s,warn=false)=>{
      $('message').textContent=s;
      $('message').classList.toggle('kn-warn',warn);
    };
    function prompt(){
      if(mode==='bar')message(start==null?'Укажите первый шарнир звена.':'Начало '+label(start)+' · укажите второй шарнир.');
      else if(mode!=='pick')message('Щёлкните по полю, чтобы добавить элемент «'+tools[mode]+'». Esc — завершить.');
      else if(!sys.bars.length)message('Расставьте точки и соедините их звеньями.');
      else if(!sys.mobility)message('Схема неподвижна. Измените закрепления или удалите связь.');
      else message('Выбор и перетаскивание меняют геометрию. Для движения используйте привод внизу.');
    }
    function stop(){
      cancelAnimationFrame(frame);frame=null;
      button('play').textContent='▶ Пуск';
    }
    function setMode(key){
      stop();mode=key;start=cursor=null;
      for(const b of page.querySelectorAll('[data-mode]'))b.setAttribute('aria-pressed',String(key===b.dataset.mode));
      svg.dataset.mode=key;
      prompt();draw();
    }
    function fitMotion(){
      const bounds=state.p.slice();
      const first=sys.bars.find(({a,b})=>['r'+a+'-'+b,'r'+b+'-'+a].includes(active()?.id));
      if(first){
        const {x,y}=state.p[model.nodes[first.b].type==='fixed'?first.b:first.a];
        for(const sign of [-1,1])bounds.push({x:x+sign*first.length,y:y+sign*first.length});
      }
      view.fit(bounds.concat(trace.map(t=>t.p)));
    }
    function draw(){
      if(state!==sys.home)view.contain(state.p);
      const v=sys.velocity(state,drive);
      const velocity=v?.map(p=>({x:p.x*rate(),y:p.y*rate()}));
      const driven=sys.bars.findIndex(({a,b})=>['r'+a+'-'+b,'r'+b+'-'+a].includes(active()?.id));
      view.paint({model,sys,state,selection,start,cursor,driven,dims:$('dims').checked,
        trace:$('trace').checked?trace:[],velocity:$('vectors').checked&&velocity});
      const p=state.p[track],speed=velocity?.[track];
      $('readout').innerHTML=p?`<span>X <b>${number(p.x)}</b></span><span>Y <b>${number(p.y)}</b></span>
        <span>Vₓ <b>${speed?number(speed.x):'—'}</b></span><span>Vᵧ <b>${speed?number(speed.y):'—'}</b></span>
        <small>мм · мм/с при заданном темпе</small>`:'Нет точек';
      button('csv').disabled=!trace.length;
      const val=state.values[drive];
      if(active()){
        const delta=val-sys.home.values[drive];
        const max=active().unit==='°'?360:sys.span*2;
        if(active().unit==='мм'&&Math.abs(delta)>Number($('range').max)){
          $('range').max=Math.abs(delta)+max;$('range').min=-Number($('range').max);
        }
        $('range').value=active().unit==='°'&&Math.abs(delta)>360?delta%360:delta;
        $('value').textContent=number(val)+' '+active().unit;
      }else $('value').textContent='—';
    }
    function controls(){
      const d=active(),max=d?.unit==='°'?360:sys.span*2;
      for(const b of page.querySelectorAll('[data-axis]'))b.setAttribute('aria-pressed',String(+b.dataset.axis===drive));
      $('drive').innerHTML=d?options(sys.drives.map((c,i)=>'q'+(i+1)+' · '+c.name),drive):'<option>Нет привода</option>';
      for(const el of [$('drive'),$('range'),$('rate'),button('play'),button('dir')])el.disabled=!d;
      $('range').min=-max;$('range').max=max;
      $('unit').textContent=d?.unit==='°'?'°/с':'мм/с';
      button('dir').textContent=sign>0?'→':'←';
      button('undo').disabled=!undo.length;button('redo').disabled=!redo.length;
      button('clear').disabled=!model.nodes.length;
    }
    function selectDrive(index){
      stop();drive=index;trace=[];controls();prompt();draw();
    }
    function stats(){
      const {W,n,R,P,size,rank,mobility,groups,floating,isolated}=sys;
      const notes=[];
      if(mobility!==W)notes.push('Зависимых связей — '+(mobility-W)+'. Возможно особое положение. Мгновенное движение не гарантирует ход.');
      if(groups>1)notes.push('Отдельных цепей — '+groups+'.');
      if(floating)notes.push('Цепей без стойки — '+floating+'. Учтено движение целиком.');
      if(isolated)notes.push('Точек без звеньев — '+isolated+'. В W не входят.');
      $('stats').innerHTML=`<div class="kn-dof"><strong>${mobility}</strong><div>Степеней свободы<small>Мгновенно · ${size} − ${rank} (ранг)</small></div></div>
        <p>W = 3 × ${n} − 2 × (${R} + ${P}) = <b>${W}</b></p>
        <small>Звенья n = ${n}　Пары R = ${R} · P = ${P}</small>`+
        (sys.drives.length>1?'<div class="kn-axes">'+sys.drives.map((c,i)=>
          '<button class="button" data-axis="'+i+'" title="Изменять '+c.name+' при остальных фиксированных координатах">q'+(i+1)+' · '+c.name+'</button>').join('')+'</div>':'')+
        notes.map(s=>'<p class="kn-note">'+s+'</p>').join('');
    }
    function inspector(){
      const {node,bar}=selection||{};
      const p=model.nodes[node],b=sys.bars[bar];
      const field=(key,title,val)=>`<label>${title}<input data-geo="${key}" value="${Number(val.toFixed(7))}" inputmode="decimal"></label>`;
      const choices={};
      model.nodes.forEach((v,i)=>choices['n'+i]=label(i)+' · '+types[v.type]);
      sys.bars.forEach(({a,b},i)=>choices['b'+i]=label(a)+label(b)+' · Звено');
      $('inspect').innerHTML=!p&&!b?'Выберите точку или звено на чертеже.':
        '<div class="kn-row"><select id="kn-object" aria-label="Элемент схемы">'+options(choices,p?'n'+node:'b'+bar)+'</select>'+btn('delete','Удалить')+'</div>'+
        (p?`<div class="kn-row">${field('x','X',p.x)}${field('y','Y',p.y)}</div>
          <div class="kn-row"><select id="kn-type" aria-label="Тип точки">${options(types,p.type)}</select>${p.type==='slider'?field('angle','Угол, °',p.angle):''}</div>`:
          '<div class="kn-row">'+field('length','Длина '+label(b.a)+label(b.b),b.length)+'</div><small>Сдвигается точка '+label(b.b)+' и меняются смежные длины.</small>')+
        (b||p?.type==='slider'?btn('prefer',b?'Вход по углу звена':'Вход по ходу ползуна'):'');
    }
    function rebuild(preferred){
      stop();trace=[];drive=0;sys=compile(model,preferred);state=sys.home;
      if(!model.nodes[track])track=Math.min(2,model.nodes.length-1);
      if(!selection||(!model.nodes[selection.node]&&!model.links[selection.bar]))
        selection=track>=0?{node:track}:null;
      $('track').innerHTML=options(model.nodes.map((_,i)=>'Точка '+label(i)),track);
      stats();controls();inspector();setMode(mode);
    }
    function commit(next,select,fit=false,history=true){
      let clean;
      try{clean=normalize(next);}catch(e){message(e.message,true);inspector();draw();return false;}
      if(history){
        undo.push(model);if(undo.length>80)undo.shift();
        redo.length=0;
      }
      model=clean;selection=select;
      if(fit){track=undefined;view.fit(model.nodes);mode='pick';}
      save(model);rebuild();
      if(fit){fitMotion();draw();}
      return true;
    }
    function history(back){
      const from=back?undo:redo,to=back?redo:undo;
      if(from.length){to.push(model);commit(from.pop(),null,true,false);}
    }
    function remove(){
      if(!selection)return;
      const next=structuredClone(model),{node,bar}=selection;
      if(node!=null){
        next.nodes.splice(node,1);
        next.links=next.links.filter(l=>l.a!==node&&l.b!==node)
          .map(({a,b})=>({a:a-(a>node),b:b-(b>node)}));
        if(node<=track)track=undefined;
      }else next.links.splice(bar,1);
      commit(next,null);
    }
    function edit(field){
      const next=structuredClone(model),{node,bar}=selection;
      const key=field.dataset.geo;
      const val=field.value.trim()?Number(field.value.replace(',','.')):NaN;
      if(key==='length'){
        if(!(val>=0.01)){inspector();message('Минимальная длина звена 0,01 мм.',true);return;}
        const link=sys.bars[bar],a=next.nodes[link.a],b=next.nodes[link.b];
        for(const k of ['x','y'])b[k]=a[k]+(b[k]-a[k])*val/link.length;
      }else if(key)next.nodes[node][key]=val;
      else next.nodes[node].type=field.value;
      commit(next,selection);
    }
    function pick(target){
      stop();selection=target;inspector();draw();
    }
    function advance(value){
      if(!active())return;
      const sample=s=>trace.push({p:s.p[track],q:s.values[drive]});
      if(!trace.length)sample(state);
      const result=sys.move(state,drive,value,sample);
      state=result.state;
      if(trace.length>2000)trace.splice(0,trace.length-2000);
      if(result.blocked){
        stop();message('Продолжение не найдено. Проверьте крайнее положение, смените направление или привод.',true);
      }else message('Движение по '+active().name+' · остальные независимые координаты зафиксированы.');
      draw();
    }
    function tick(now){
      const dt=Math.min(0.06,(now-last)/1000);last=now;
      advance(state.values[drive]+rate()*dt);
      if(frame!=null)frame=requestAnimationFrame(tick);
    }
    function play(){
      if(frame!=null){stop();return;}
      if(!active())return;
      setMode('pick');last=performance.now();frame=requestAnimationFrame(tick);
      button('play').textContent='Ⅱ Пауза';
    }
    function prefer(){
      const b=sys.bars[selection.bar];
      const id=b?(model.nodes[b.b].type==='fixed'?'r'+b.b+'-'+b.a:'r'+b.a+'-'+b.b):'s'+selection.node;
      if(compile(model,id).drives[0]?.id!==id){
        message('Эта координата не задаёт независимое движение в исходном положении.',true);return;
      }
      rebuild(id);message('Вход изменён. Привод — '+active().name+'.');
    }
    function exportTrace(){
      stop();
      const data=['q ('+active().unit+');X (мм);Y (мм)',...trace.map(({p,q})=>[q,p.x,p.y].map(v=>String(+v.toFixed(8)).replace('.',',')).join(';'))];
      download('\ufeff'+data.join('\r\n'),'trajectory-'+label(track)+'.csv','text/csv');
    }
    const actions={
      play,prefer,delete:remove,csv:exportTrace,
      dir:()=>{sign*=-1;controls();draw();},
      reset:()=>{stop();state=sys.home;trace=[];prompt();draw();},
      clear:()=>commit(presets.empty(),null,true),
      undo:()=>history(true),redo:()=>history(false),
      fit:()=>{fitMotion();draw();},
      minus:()=>{view.zoom(0.8);draw();},plus:()=>{view.zoom(1.25);draw();},
      help:()=>{stop();$('help').showModal();},close:()=>$('help').close()
    };
    page.addEventListener('click',e=>{
      const b=e.target.closest('button');
      if(!b)return;
      if(b.dataset.axis!=null)selectDrive(+b.dataset.axis);
      else if(b.dataset.mode)setMode(b.dataset.mode);
      else actions[b.dataset.kin]?.();
    });
    page.addEventListener('change',({target:t})=>{
      if(t===$('template')&&t.value){
        commit(presets[t.value](),null,true);t.value='';
      }else if(t===$('drive')){
        selectDrive(+t.value);
      }else if(t===$('track')){
        track=+t.value;trace=[];draw();
      }else if(t===$('object')){
        pick({[t.value[0]==='n'?'node':'bar']:+t.value.slice(1)});
      }else if(t.dataset.geo||t===$('type'))edit(t);
      else draw();
    });
    $('range').oninput=()=>{
      stop();advance(sys.home.values[drive]+Number($('range').value));
    };
    function keydown(e){
      if(document.querySelector('dialog[open]'))return;
      if(e.key==='Enter'&&e.target.dataset.geo){e.target.blur();return;}
      if(e.key==='F1'){e.preventDefault();actions.help();return;}
      if(e.key==='Escape'){drag=null;setMode('pick');return;}
      if(e.target.matches('input,select,textarea'))return;
      if(e.key==='Delete')remove();
      if((e.ctrlKey||e.metaKey)&&['KeyZ','KeyY'].includes(e.code)){
        e.preventDefault();history(e.code==='KeyZ'&&!e.shiftKey);
      }
    }
    const coords=e=>view.world(e,$('snap').checked?5:0);
    svg.addEventListener('pointerdown',e=>{
      if(drag||e.button>1)return;
      const node=e.target.closest('[data-node]')?.dataset.node;
      const bar=e.target.closest('[data-bar]')?.dataset.bar;
      stop();
      if(e.button===1||(mode==='pick'&&node==null&&bar==null)){
        drag={pan:true,x:e.clientX,y:e.clientY};
      }else if(mode==='bar'){
        if(node==null){message('Щёлкните по существующей точке.',true);return;}
        if(start==null){start=+node;cursor=null;prompt();draw();return;}
        const next=structuredClone(model);
        next.links.push({a:start,b:+node});
        commit(next,{bar:next.links.length-1});return;
      }else if(mode!=='pick'){
        if(node!=null){message('В этом месте уже есть точка. Выберите её для изменения типа.',true);return;}
        const next=structuredClone(model);
        next.nodes.push({...coords(e),type:mode,angle:0});
        commit(next,{node:next.nodes.length-1});return;
      }else if(node!=null){
        pick({node:+node});
        if(state!==sys.home){message('Для изменения точек сначала нажмите «В начало».');return;}
        drag={node:+node,x:e.clientX,y:e.clientY};
      }else{pick({bar:+bar});return;}
      svg.setPointerCapture(e.pointerId);
    });
    svg.addEventListener('pointermove',e=>{
      if(!drag){
        if(start!=null){cursor=coords(e);draw();}
        return;
      }
      const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
      if(drag.pan){
        view.pan(dx,dy);drag.x=e.clientX;drag.y=e.clientY;draw();
      }else if(drag.next||Math.hypot(dx,dy)>3){
        const p=coords(e);
        const next=structuredClone(model);Object.assign(next.nodes[drag.node],p);
        try{
          const preview=compile(next);drag.next=next;
          view.paint({model:next,sys:preview,state:preview.home,selection,trace:[],dims:true});
          message(label(drag.node)+' · X '+number(p.x)+'   Y '+number(p.y)+' мм');
        }catch(error){drag.next=null;draw();message(error.message,true);}
      }
    });
    svg.onpointerup=()=>{
      if(drag?.next)commit(drag.next,selection);
      drag=null;
    };
    svg.onlostpointercapture=()=>{if(drag){drag=null;draw();}};
    svg.addEventListener('wheel',e=>{
      e.preventDefault();view.zoom(e.deltaY<0?1.14:1/1.14,view.world(e));draw();
    },{passive:false});
    try{model=normalize(saved??presets.rocker());}
    catch(e){announce(e.message);model=presets.rocker();}
    rebuild();fitMotion();draw();
    if(fromCrank)commit(fromCrank,null,true);
    const observer=new ResizeObserver(()=>{
      view.resize();
      if(mode==='pick'&&!drag)view.contain(state.p);
      draw();
    });
    observer.observe(svg);
    document.addEventListener('keydown',keydown);
    return {stop,snapshot:()=>model,destroy(){
      stop();observer.disconnect();document.removeEventListener('keydown',keydown);
    }};
  }
  root.SoftneerKinematicEditor={mount};
})(globalThis);
