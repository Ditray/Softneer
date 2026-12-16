(function(root){
  'use strict';
  const interpretation=root.SoftneerInterpretation;
  const dictionary=root.SoftneerGlossary;
  const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  // The paths show conventions, not the current geometry. The amber overlay calls
  // out an element, dimension or direction. Values are always escaped text.
  const path=d=>'<path d="'+d+'"/>';
  const ring=(x,y,r)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'"/>';
  const dot=(x,y)=>'<circle cx="'+x+'" cy="'+y+'" r="4" fill="currentColor"/>';
  const line=(x,y,X,Y)=>{
    const l=Math.hypot(X-x,Y-y),u=(X-x)/l,v=(Y-y)/l;
    return path('M'+x+' '+y+'L'+X+' '+Y+[ [x,y,1],[X,Y,-1] ].map(([a,b,k])=>
      'M'+(a+k*6*u-3*v)+' '+(b+k*6*v+3*u)+'L'+a+' '+b+'L'+(a+k*6*u+3*v)+' '+(b+k*6*v-3*u)).join(''));
  };
  const labels=(...rows)=>rows.map(([x,y,s])=>'<text x="'+x+'" y="'+y+'">'+esc(s)+'</text>').join('');
  function diagram(id,key,title){
    const is=names=>names.split(' ').includes(key);
    const inSet=names=>names.split(' ').includes(id);
    let base='',call='',legend='';
    const left=ring(76,49,22),right=ring(135,49,37);
    if(inSet('gear helical tooth bevel sizing crossed span beveloid meshfit involuteSpline face rack worm mesherror')){
      if(is('module m angle alpha left right x1 x2 x mMin mMax s sTol space eTol measured count')){
        base=path('M29 80H211M20 49H220M29 72H56Q62 71 67 52L80 18H93L105 52Q110 72 115 72H127Q132 72 137 52L150 18H163L175 52Q180 72 185 72H211');
        call=is('alpha angle left right')?path('M66 51V9M66 30Q72 30 75 33M66 51L83 9'):
          is('x1 x2 x')?line(39,49,39,72):is('s sTol')?line(68,49,104,49):is('space eTol')?line(104,49,138,49):line(66,40,136,40);
        legend=labels([191,44,'p'],[120,93,'Шаг p = πm']);
      }else if(is('helix beta width b1 b2 delta crown khb kfb')){
        base=path('M50 20H188V77H50Z M65 20L90 77 M87 20L112 77 M109 20L134 77 M131 20L156 77 M153 20L178 77');
        call=is('width khb kfb')?line(199,20,199,77):path('M87 20V77M87 20L112 77 M87 55Q94 55 101 52');
        legend=labels([209,54,'b'],[79,49,'β']);
      }else{
        base=left+right+ring(76,49,6)+ring(135,49,10)+path('M30 49H198M76 17V83M135 6V88');
        call=is('z2 Z yb')?right:is('center')?line(76,49,135,49):is('z z1 diameter d')?line(54,49,98,49):
          is('force ft')?path('M98 73V16L94 23M98 16L102 23'):is('n rpm T torque')?path('M49 58A29 29 0 0 1 77 20L70 16M77 20L70 25'):dot(98,49);
        legend=labels([42,29,'1'],[178,22,'2']);
      }
    }else if(inSet('bolt screw')){
      base=path('M62 15H178V24H62ZM110 24V85H130V24M56 31H110M56 54H110M56 70H110M130 31H184M130 54H184M130 70H184M55 31V70M185 31V70M87 71V85H152V71M120 4V95M110 64L130 59M110 71L130 66M110 78L130 73M110 85L130 80');
      call=is('d diameter')?line(110,44,130,44):is('pitch p alpha')?line(139,59,139,66):
        is('tightening nutFactor mu n')?path('M79 9H159L151 4M159 9L151 14'):
        is('kc settlement')?line(41,31,41,70):line(166,25,166,69);
      legend=labels([28,53,'kс'],[203,52,'F']);
    }else if(inSet('joint split')){
      base=path('M37 18H191V80H37ZM21 49H211M114 9V91')+ring(114,49,16);
      for(const x of [51,177])for(const y of [31,67])base+=ring(x,y,6);
      call=is('bore')?line(98,49,130,49):is('w shape')?line(37,9,191,9):is('h')?line(25,18,25,80):
        is('ex')?line(114,36,151,36):is('ey')?line(151,49,151,32):
        is('x')?line(51,31,114,31):is('y')?line(51,31,51,49):
        is('F load Mx My maxForce minForce')?ring(151,32,8)+dot(151,32):ring(51,31,9)+dot(51,31);
      legend=labels([217,53,'X'],[126,12,'Y'],[158,20,'F']);
    }else if(inSet('assembly gearbox network shaft beam')){
      base=path('M20 44H220V56H20Z M39 56L30 71H48ZM201 56L192 71H210ZM100 20H124V79H100ZM10 50H230');
      call=is('span length')?line(39,85,201,85):is('diameter d di')?line(66,44,66,56):is('x')?line(39,30,112,30):
        is('width')?line(100,12,124,12):is('capacity c cA cB bearingType support target')?ring(key==='cB'?201:39,64,13):
        is('fy fz allowLine load')?path('M112 6V38L106 30M112 38L118 30'):path('M108 22V78M116 22V78');
      legend=labels([25,84,'A'],[216,84,'B'],[159,42,'x →']);
    }else if(inSet('planetary shiftplanet bearing roller journal')){
      base=ring(120,49,42)+ring(120,49,35)+ring(120,49,15);
      for(let i=0;i<6;i++)base+=ring(120+25*Math.cos(i*Math.PI/3),49+25*Math.sin(i*Math.PI/3),10);
      call=is('sun s d inner')?ring(120,49,15):is('r outer')?ring(120,49,35):is('a')?line(120,49,145,49):
        is('load F')?path('M38 49H77L69 43M77 49L69 55'):ring(145,49,10);
      legend=labels([56,40,'P'],[181,54,'↻']);
    }else if(inSet('hydraulic')){
      base=path('M32 17H168V43H72V55H168V81H32ZM72 17V81H60V17ZM168 43H212V55H168M40 17V9M147 17V9');
      call=is('rod')?line(197,43,197,55):is('bore')?line(47,17,47,81):path('M83 31H152L144 26M152 31L144 36');
      legend=labels([20,53,'D'],[203,36,'d']);
    }else if(inSet('circuit hydrodrive pump turbine converter')){
      base=ring(57,49,20)+ring(183,49,20)+path('M57 29V11H183V29M57 69V87H183V69 M16 49H37 M203 49H224 M50 42L57 30L64 42Z M176 31H190L183 42Z');
      call=/^pump|^inlet|^suction|^vapour|^system/.test(key)?ring(57,49,20):/^motor|^load|^torque|^eta|^ratio/.test(key)?ring(183,49,20):
        path('M79 11H153L145 6M153 11L145 16');
      legend=labels([57,60,'1'],[183,60,'2'],[120,27,'Q']);
    }else if(inSet('pipeline hammer bend venturi slit pad')){
      base=path('M23 22H85L141 37H212M23 76H85L141 61H212M16 49H222');
      call=is('diameter d1 inlet')?line(56,22,56,76):is('throat d2 gap outlet')?line(170,37,170,61):
        is('length L B width')?line(23,87,212,87):path('M67 49H176L167 43M176 49L167 55');
      legend=labels([39,15,'1'],[187,30,'2'],[104,43,'Q']);
    }else if(inSet('orifice hydrostat')){
      base=path('M46 9V82H168V72M168 60V9M46 26H168M57 34H81M64 39H74M168 61Q198 62 211 84M168 71Q187 72 195 84');
      call=is('diameter coefficient')?line(178,60,178,72):is('reservoir width')?line(46,17,168,17):line(118,26,118,66);
      legend=labels([103,50,'H']);
    }else if(inSet('compression extension leg disc')){
      base=path('M77 11H163M77 87H163M87 11L153 19L87 29L153 39L87 49L153 59L87 69L153 79L87 87');
      call=is('D')?line(87,49,153,49):is('d t')?ring(109,32,5):is('L s h')?line(175,11,175,87):path('M120 1V16L115 9M120 16L125 9M120 96V81L125 88M120 81L115 88');
      legend=labels([64,17,'F'],[189,53,'L']);
    }else if(inSet('stress')){
      base=path('M79 30H141V84H79ZM79 30L100 12H162V66L141 84M141 30L162 12');
      call=is('x xy')?path('M153 51H206L198 46M206 51L198 56'):is('z xz')?path('M134 34L178 5L169 6M178 5L174 15'):path('M108 53V6L103 14M108 6L113 14');
      legend=labels([216,54,'X'],[97,12,'Y'],[188,13,'Z']);
    }else if(inSet('fatigue gearlife spectrum polymer')){
      base=path('M42 8V79H213M46 20L102 36L161 63H199M101 36V79');
      call=dot(102,36)+(is('cycles N life bins hours blockHours capacity')?line(43,69,101,69):line(62,36,62,79));
      legend=labels([29,19,'σ'],[200,93,'N']);
    }else if(inSet('motion')){
      base=ring(63,55,32)+path('M63 55L82 29L180 55H49M164 41H196V69H164Z');
      call=is('rod')?line(82,29,180,55):line(63,55,82,29);
      legend=labels([62,29,'r'],[142,31,'l']);
    }else if(inSet('belt chain timing variable')){
      base=ring(64,49,19)+ring(171,49,32)+path('M62 30L167 17M62 68L167 81');
      call=is('z d T n')?ring(64,49,19):is('Z D')?ring(171,49,32):line(64,49,171,49);
      legend=labels([64,53,'1'],[171,53,'2']);
    }else if(inSet('fits')){
      base=path('M23 54H219 M52 15H104V44H52Z M132 48H184V77H132Z');
      call=is('esHole hole upper')?line(45,15,45,54):is('eiHole lower')?line(45,44,45,54):is('shaft eiShaft')?line(194,54,194,77):is('esShaft')?line(194,48,194,54):line(52,87,184,87);
      legend=labels([78,33,'+'],[157,68,'−'],[18,58,'0']);
    }else if(inSet('key woodruff spline polygon hirth')){
      base=ring(120,49,42)+ring(120,49,27)+path('M69 49H171M120 6V92M110 16H130V29H110Z');
      call=is('b')?line(110,12,130,12):is('h depth')?line(137,16,137,29):
        is('d diameter')?line(93,49,147,49):is('T torque')?path('M167 35Q175 54 160 74L161 63M160 74L171 68'):path('M130 16V29');
      legend=labels([85,44,'d'],[185,51,'T']);
    }else if(inSet('pin')){
      base=path('M30 40H210V60H30ZM44 23H77V76H44ZM87 23H153V76H87ZM163 23H196V76H163Z');
      call=is('b')?line(87,32,153,32):is('a')?line(44,32,77,32):is('g')?line(77,14,87,14):
        is('d')?line(217,40,217,60):path('M120 5V38L115 32M120 38L125 32 M61 92V64L56 70M61 64L66 70M179 92V64L174 70M179 64L184 70');
      legend=labels([109,14,'F']);
    }else if(inSet('stack')){
      base=path('M32 29H208V68H32ZM85 29V68M166 29V68M32 20V81M208 20V81');
      call=is('sign')?path('M39 43H78L70 38M78 43L70 48M156 43H98L106 38M98 43L106 48'):line(85,57,166,57);
      legend=labels([58,22,'A'],[126,22,'B'],[187,22,'C'],[120,88,'Σ']);
    }else if(inSet('hertz')){
      base=ring(120,28,21)+ring(120,70,21);
      call=is('r')?line(120,28,141,28):is('R')?line(120,70,141,70):path('M100 49H140');
      legend=labels([82,28,'1'],[82,75,'2']);
    }else{
      base=path('M29 36H211V62H29ZM67 14H174V36H67ZM67 62H174V84H67ZM19 49H221');
      call=is('D')?line(189,14,189,84):is('d di diameter')?line(43,36,43,62):is('L length b')?line(67,7,174,7):
        is('F axial pull hold')?path('M147 49H219L212 43M219 49L212 55'):path('M67 36H174M67 62H174');
      legend=labels([121,29,'2'],[121,54,'1']);
    }
    return `<svg viewBox="0 0 240 98" role="img" aria-label="${esc(title)} · условная схема"><g stroke="#7ea5c6" stroke-width="1.45" fill="none">${base}</g><g stroke="#ffba65" color="#ffba65" fill="none" stroke-width="2">${call}</g><g fill="#e1efff" text-anchor="middle" font-size="10">${legend}</g></svg>`;
  }
  function lookup(id,key,row=false){
    if(id==='motion'&&key==='theta')return 'Угол кривошипа от положительного направления оси ползуна. При 0° ползун находится в крайнем правом положении';
    let name=id+'.'+(row?'row.':'')+key;
    for(let i=0;i<6;i++){
      const s=dictionary[name];
      if(!s)throw Error('Missing reference '+name);
      if(!s.startsWith('@'))return s;
      name=s.slice(1);
    }
    throw Error('Circular reference '+name);
  }
  function fields(tool){
    return [...tool.fields.map(f=>({...f,row:false})),...(tool.rows?.fields||[]).map((f,i)=>({...f,label:f.label||tool.rows.labels[i],row:true}))];
  }
  function hint(key,label,row=false){
    return `<button class="hint" type="button" aria-label="Подсказка · ${esc(label)}" data-hint="${esc(key)}" data-column="${row?'1':'0'}">?</button>`;
  }
  function mount(main,get,freeze,links,format){
    const panel=document.createElement('dialog'),tip=document.createElement('div');
    tip.id='field-tip';tip.setAttribute('role','tooltip');tip.hidden=true;
    panel.className='dialog manual';panel.setAttribute('aria-labelledby','manual-title');
    document.body.append(tip,panel);
    let current,timer,hideTimer,pinned;
    function close(){
      clearTimeout(timer);clearTimeout(hideTimer);
      current?.removeAttribute('aria-describedby');current=null;pinned=false;tip.hidden=true;
    }
    function show(anchor,stick){
      if(!anchor?.isConnected)return;
      const {id,tool,raw}=get();if(!tool)return;
      const key=anchor.dataset.hint||anchor.dataset.pairField||anchor.dataset.angle||anchor.name;
      const row=anchor.dataset.column==='1'||anchor.dataset.row!==undefined||anchor.hasAttribute('data-pair-field');
      const f=key==='theta'&&id==='motion'?{label:'Угол кривошипа',unit:'°'}:fields(tool).find(f=>f.key===key&&f.row===row);if(!f)return;
      close();current=anchor;pinned=stick;
      const val=anchor.matches('input,textarea,select')?anchor.value:row?null:raw[key];
      const display=f.options?.find(([k])=>String(k)===String(val))?.[1]??val;
      tip.innerHTML=`<strong>${esc(f.label)}</strong>${diagram(id,key,f.label)}
        <p>${esc(lookup(id,key,row))}.</p><div>${val!=null&&!f.multiline?esc(String(display).slice(0,40))+' ':''}${esc(f.unit)}<span>Shift+F1 · Методика</span></div>`;
      anchor.setAttribute('aria-describedby',tip.id);tip.hidden=false;
      const r=anchor.getBoundingClientRect(),w=tip.offsetWidth,h=tip.offsetHeight;
      tip.style.left=Math.max(6,Math.min(innerWidth-w-7,r.right+w+15<innerWidth?r.right+9:r.left-w-9))+'px';
      tip.style.top=Math.max(6,Math.min(innerHeight-h-7,r.top-16))+'px';
    }
    function open(){
      const {id,tool,metrics,result}=get();if(!tool)return;
      close();freeze();
      panel.innerHTML=`<div class="panel-head"><h2 id="manual-title">${esc(tool.name)}</h2><button class="icon-button" aria-label="Закрыть">✕</button></div>
        <div class="manual-body"><p>${esc(tool.subtitle)}</p>
        <h3>Метод расчёта</h3><div class="manual-rule">${esc(tool.method)}</div>
        <h3>Как читать результат</h3><p>${esc(interpretation[id])}</p>
        <h3>Условия применения</h3><p>${esc(tool.note)}</p>
        ${result?'<h3>Текущий результат</h3><ul>'+metrics.map(m=>'<li>'+esc(m.label)+' · <b>'+esc(format(m.value,m.digits))+' '+esc(m.unit)+'</b></li>').join('')+'</ul>':''}
        ${tool.sources.length?'<h3>Источники</h3>'+links(tool.sources):''}
        <h3>Обозначения и ввод</h3>
        ${fields(tool).map(f=>`<article>${diagram(id,f.key,f.label)}<div><strong>${f.row?'Таблица · ':''}${esc(f.label)} ${esc(f.unit)}</strong><p>${esc(lookup(id,f.key,f.row))}.</p></div></article>`).join('')}</div>`;
      panel.querySelector('button').onclick=()=>panel.close();panel.showModal();panel.scrollTop=0;
    }
    main.addEventListener('pointerover',e=>{
      const a=e.target.closest('.hint');
      if(!a||pinned)return;
      clearTimeout(timer);clearTimeout(hideTimer);timer=setTimeout(()=>show(a,false),190);
    });
    function delayClose(){clearTimeout(timer);if(!pinned)hideTimer=setTimeout(close,195);}
    main.addEventListener('pointerout',e=>{if(e.target.closest('.hint'))delayClose();});
    tip.onpointerenter=()=>clearTimeout(hideTimer);tip.onpointerleave=delayClose;
    main.addEventListener('focusin',e=>{if(e.target.matches('.hint')&&e.target.matches(':focus-visible'))show(e.target,false);});
    main.addEventListener('focusout',e=>{if(e.target===current&&!pinned)close();});
    document.addEventListener('click',e=>{
      const a=e.target.closest('.hint');
      if(a){if(a===current&&pinned)close();else show(a,true);}
      else if(!tip.contains(e.target))close();
    });
    document.addEventListener('keydown',e=>{
      if(e.key==='Escape')close();
      if(e.key==='F1'&&!document.querySelector('dialog[open]')&&get().tool){
        e.preventDefault();
        const a=document.activeElement;
        if(!e.shiftKey&&a.matches('#parameters [name],.hint,[data-pair-field],[data-angle]')&&current!==a)show(a,true);
        else open();
      }
    });
    window.addEventListener('resize',close);
    window.addEventListener('scroll',e=>{if(!tip.contains(e.target))close();},true);
    main.addEventListener('input',close);
    return {open,close};
  }
  root.SoftneerReference={lookup,fields,diagram,hint,mount,interpretation};
})(globalThis);
