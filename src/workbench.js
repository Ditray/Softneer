(function(root){
  'use strict';
  function tree(id,read,tools,esc){
    document.body.classList.toggle('calculating',!!tools[id]);
    document.getElementById('work-status').hidden=!tools[id]||root.SoftneerStations.pages.some(p=>p.route===location.hash.slice(1))||(id==='motion'&&location.hash==='#motion');
    const box=document.getElementById('project-tree');
    const keys=Object.keys(tools).filter(k=>read(k)||root.SoftneerStations.pages.some(p=>p.id===k&&read(p.key))||(k==='motion'&&read('kinematics'))||k===id||read('variants.'+k)?.length);
    box.innerHTML='<p class="nav-title">Расчёты и варианты</p>'+keys.map(k=>{
      const list=read('variants.'+k);
      return '<a class="nav-link" href="#'+k+'" '+(id===k?'aria-current="page"':'')+'>'+esc(['motion','bearing','involuteSpline'].includes(k)?tools[k].nav:tools[k].name)+'</a>'+
        (Array.isArray(list)?list.map((v,i)=>'<button data-variant-id="'+k+'" data-number="'+i+'">'+esc(v.name)+'</button>').join(''):'');
    }).join('')+(keys.length?'':'<p>Здесь появятся изменённые расчёты и сохранённые варианты.</p>');
    if(!tools[id])document.querySelector('[data-tree=navigation]').click();
  }
  function bind(main,tool,reference){
    const detail=main.querySelector('.detail');
    detail.dataset.tab='summary';
    for(const button of detail.querySelectorAll('[data-result]'))button.onclick=()=>{
      detail.dataset.tab=button.dataset.result;
      for(const b of detail.querySelectorAll('[data-result]'))b.setAttribute('aria-pressed',String(b===button));
      if(detail.getBoundingClientRect().bottom>innerHeight-30)detail.scrollIntoView({block:'nearest'});
    };
    const jump=main.querySelector('[data-jump]');
    if(jump){
      const body=main.querySelector('.workspace .panel-body'),editor=main.querySelector('#row-editor');
      jump.onclick=()=>{
        const atRows=body.scrollTop>0&&editor.getBoundingClientRect().top<body.getBoundingClientRect().top+40;
        if(atRows)body.scrollTop=0;else body.scrollTop+=editor.getBoundingClientRect().top-body.getBoundingClientRect().top-6;
      };
      body.onscroll=()=>{jump.textContent=body.scrollTop>0&&editor.getBoundingClientRect().top<body.getBoundingClientRect().top+40?'Ввод ↑':'Таблица ↓';};
    }
    for(const input of main.querySelectorAll('[data-pair-field]')){
      const label=input.closest('label');
      const span=document.createElement('span');span.className='field-label';
      label.before(span);span.append(label);
      span.insertAdjacentHTML('beforeend',reference.hint(input.dataset.pairField,label.textContent,true));
    }
  }
  function status(main,error,warnings){
    const n=error?1:warnings.length;
    const message=main.querySelector('[data-result=notice] b');
    const bar=document.getElementById('work-status');
    const level=error?'error':n?'warn':'ok';
    const title=error?'Ошибка ввода':n?'Есть замечания':'Рассчитано';
    if(message.textContent!==String(n))message.textContent=n;
    if(bar.dataset.level!==level||bar.dataset.count!==String(n)){
      bar.dataset.level=level;bar.dataset.count=n;
      bar.innerHTML='<button><i></i>'+title+(n?' · '+n:'')+'</button><span>Автопересчёт</span><span>F1 · Параметр　 Shift+F1 · Методика　 Ctrl+S · Проект</span>';
      bar.firstChild.onclick=()=>main.querySelector('[data-result=notice]').click();
    }
    main.querySelector('.detail').dataset.level=level;
  }
  function init(main,read,write,save,get,esc){
    const toggle=document.getElementById('tree-toggle');
    const compact=on=>{
      document.body.classList.toggle('no-tree',on);
      toggle.setAttribute('aria-expanded',String(!on));
    };
    compact(read('compact')===true);
    toggle.onclick=()=>{const on=!document.body.classList.contains('no-tree');compact(on);write('compact',on);};
    document.getElementById('quick-save').onclick=save;
    document.addEventListener('keydown',e=>{
      if(document.querySelector('dialog[open]'))return;
      if(e.key==='F5'&&get().tool){e.preventDefault();main.querySelector('[data-action=calculate]').click();}
      if((e.ctrlKey||e.metaKey)&&e.code==='KeyS'){e.preventDefault();save();}
    });
    let pending;
    const treeBox=document.getElementById('project-tree');
    for(const t of document.querySelectorAll('[data-tree]'))t.onclick=()=>{
      for(const b of document.querySelectorAll('[data-tree]')){
        document.getElementById(b.dataset.tree).hidden=t!==b;
        b.setAttribute('aria-pressed',String(t===b));
      }
      if(t.dataset.tree==='project-tree')tree(get().id,read,root.SoftneerTools,esc);
    };
    const openVariant=()=>{
      if(!pending)return;
      const {id,index}=pending;pending=null;
      if(get().id!==id||get().example)return;
      main.querySelector('[data-action=variants]')?.click();
      const entry=document.querySelectorAll('dialog[open] [data-variant]')[index];
      entry?.focus();
    };
    treeBox.onclick=e=>{
      const btn=e.target.closest('[data-variant-id]');if(!btn)return;
      const id=btn.dataset.variantId;
      pending={id,index:Number(btn.dataset.number)};
      const path=id==='motion'?'motion/crank':root.SoftneerStations.standalone(id);
      if(location.hash!=='#'+path)location.hash=path;else openVariant();
    };
    window.addEventListener('hashchange',()=>queueMicrotask(openVariant));
    document.addEventListener('close',()=>{if(!treeBox.hidden)document.querySelector('[data-tree=project-tree]').click();},true);
  }
  root.SoftneerWorkbench={tree,bind,status,init};
})(globalThis);
