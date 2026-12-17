(function () {
  'use strict';

  const E = window.SoftneerEngine;
  const CAD = window.SoftneerCAD;
  const { articles } = window.SoftneerContent;
  const tools = window.SoftneerTools;
  const spectrum = window.SoftneerSpectrum;
  const Draw = window.SoftneerDraw;
  const main = document.getElementById('main');
  const nav = document.getElementById('navigation');
  const sidebar = document.getElementById('sidebar');
  const breadcrumb = document.getElementById('breadcrumb');
  const menuToggle = document.getElementById('menu-toggle');
  const searchDialog = document.getElementById('search-dialog');
  const searchInput = document.getElementById('search-input');
  const toast = document.getElementById('toast');
  const storagePrefix = 'softneer.v1.';
  const storageFallback = new Map();
  const guide=window.SoftneerGuide;
  const project=window.SoftneerProject;
  const stations=window.SoftneerStations;
  let station;
  const {defaultInput,validRowCount,parseField}=project;
  const extras = {
    guide: {nav:'Все расчёты',name:'Инженерные расчёты',group:'Рабочее пространство',icon:'layers'},
    handbook: { nav: 'Инженерный справочник', name: 'Инженерный справочник', group: 'База знаний', icon: 'book' },
    catalog: { nav: 'Каталог STEP', name: 'Библиотека STEP', group: 'База знаний', icon: 'cube' }
  };
  const pages = { ...tools, ...extras };
  const icons = {
    gear: '<path d="M10 2h4l.6 2.6 2 .9 2.4-1.1 2 3.5-1.8 1.9.3 2.2 2.1 1.6-1 3.9-2.7-.1-1.6 1.5-.4 2.7h-4l-.9-2.6-2.1-.7-2.4 1.2-2.2-3.3 1.7-2.1-.5-2.2L2 10.5l.8-3.9h2.8L7 5l.3-2.7L10 2Z"/><circle cx="12" cy="12" r="3.4"/>',
    ruler: '<path d="m4 16 12-12 4 4L8 20l-4-4Zm4-4 2 2m1-5 2 2m1-5 2 2"/>',
    layers: '<path d="m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5"/>',
    bearing: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/><path d="M12 3v5m0 8v5m-9-9h5m8 0h5"/>',
    spline: '<path d="M3 7h5V4h8v3h5v10h-5v3H8v-3H3V7Z"/><path d="M8 10h8m-8 4h8"/>',
    time: '<circle cx="12" cy="12" r="9"/><path d="M12 7v6l3 2"/>',
    branch: '<circle cx="5" cy="16" r="2"/><circle cx="12" cy="8" r="2"/><circle cx="20" cy="13" r="2"/><path d="m6.5 14.5 4-5m3.3-.3 4.4 2.6"/>',
    drop: '<path d="M12 3c2 3.5 7 8 7 12a7 7 0 0 1-14 0c0-4 5-8.5 7-12Z"/><path d="M9 15a3 3 0 0 0 3 3"/>',
    book: '<path d="M12 6c-3-2-6-2-9-1v14c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1Zm0 0v14"/>',
    cube: '<path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Zm-8 4.5 8 4.5 8-4.5M12 12v9"/>',
    search: '<circle cx="10.5" cy="10.5" r="5.5"/><path d="m15 15 4 4"/>',
    chevron: '<path d="m9 6 6 6-6 6"/>',
    download: '<path d="M12 3v12m-4-4 4 4 4-4M4 16v4h16v-4"/>',
    upload: '<path d="M12 16V4m-4 4 4-4 4 4M4 16v4h16v-4"/>',
    input: '<path d="M5 4v16m7-16v16m7-16v16M3 8h4m3 7h4m3-6h4"/>',
    chart: '<path d="M4 4v16h16M8 15l4-4 3 1 5-6"/>',
    activity: '<path d="M3 12h4l3-6 4 12 3-6h4"/>',
    refresh: '<path d="M19 9a7 7 0 1 0 0 6m0-10v4h-4"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    close: '<path d="m6 6 12 12m0-12L6 18"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    play: '<path d="m8 5 11 7-11 7V5Z"/>',
    pause: '<path d="M9 5v14m6-14v14"/>',
    trash: '<path d="M4 6h16m-14 0 1 14h10l1-14M9 6V3h6v3m-5 4v6m4-6v6"/>'
  };
  const svg = icon => `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[icon] || icons.chart}</svg>`;
  const mark = icon => `<span data-icon="${icon}">${svg(icon)}</span>`;
  const text = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
  const normalize = value => String(value).toLowerCase().replaceAll('ё', 'е').replace(/[×х]/g, 'x').trim();
  const matches = (haystack, query) => normalize(query).split(/\s+/).every(word => normalize(haystack).includes(word));
  const link = ([label, url]) => `<a href="${text(url)}" target="_blank" rel="noopener noreferrer">${text(label)}</a>`;
  const links = sources => sources.map(link).join(' · ');
  const button = (name, label, icon, className = '') => `<button type="button" class="button ${className}" data-action="${name}">${icon ? mark(icon) : ''}${label}</button>`;
  const formatters=new Map();
  const format = (value, digits = 2) => {
    if (typeof value !== 'number') return String(value ?? '—');
    if (!Number.isFinite(value)) return value === Infinity ? '∞' : '—';
    const scientific=(value!==0 && Math.abs(value)<10**-digits && digits>0)||Math.abs(value)>=1e9;
    const key=scientific?'exp':digits;
    if(!formatters.has(key)) formatters.set(key,new Intl.NumberFormat('ru-RU',scientific
      ? {notation:'scientific',maximumFractionDigits:3}:{maximumFractionDigits:digits}));
    return formatters.get(key).format(Object.is(value,-0)?0:value);
  };

  const groups = [
    ['Рабочее пространство', ['guide', 'assembly', 'joint', 'circuit']],
    ['Системы передач', ['gearbox', 'planetary', 'gear', 'helical', 'bevel', 'sizing', 'tooth', 'mesherror', 'spectrum', 'shaft', 'bearing', 'roller', 'fatigue']],
    ['Соединения', ['bolt', 'spline']],
    ['Допуски и посадки', ['fits', 'stack']],
    ['Гидравлика', ['pipeline', 'pump', 'hydrostat', 'orifice', 'venturi', 'slit', 'bend', 'hammer', 'hydrodrive', 'hydraulic', 'turbine', 'converter']],
    ['Моделирование', ['motion']],
    ['База знаний', ['handbook', 'catalog']]
  ];
  for (const [id, tool] of Object.entries({...window.SoftneerMachine,...window.SoftneerSpecial})) {
    let group = groups.find(([name]) => name === tool.group);
    if (!group) {
      group = [tool.group, []];
      groups.splice(groups.findIndex(([name]) => name === 'Гидравлика'), 0, group);
    }
    group[1].push(id);
  }
  const captions = {
    gear: ['Геометрия зацепления', 'ЭСКИЗ · ММ'],
    fits: ['Поля допусков', 'ОТКЛОНЕНИЯ · МКМ'],
    stack: ['Предельные значения', 'ЗАМЫКАЮЩЕЕ ЗВЕНО · ММ'],
    bearing: ['Зависимость ресурса от нагрузки', 'C И n ПОСТОЯННЫ'],
    spline: ['Схема сечения', 'УСЛОВНЫЙ ПРОФИЛЬ'],
    fatigue: ['Вклад ступеней в повреждение', 'ПОВРЕЖДЕНИЕ nᵢ/Nᵢ'],
    motion: ['Кинематическая схема', 'ПОЛОЖЕНИЕ · ММ'],
    hydraulic: ['Схема цилиндра', 'АКТИВНАЯ ПОЛОСТЬ']
  };

  let state = {};
  let studio,viewport;
  const reference=window.SoftneerReference;
  const manual=reference.mount(main,()=>state,freezeModel,links,format);
  const bench=window.SoftneerWorkbench;
  const hasScene=id=>window.SoftneerGeometry.supported.includes(id);
  const lab=window.SoftneerLab.create({text,format,download,button,get:()=>state,
    update:updateModel,parse:parseDraft,read,write,announce});
  let resizeObserver;
  let toastTimer;
  let motionFrame, mechanism, pendingCrank;
  let imported = [];
  let catalogDatabase;
  let catalogReady;

  document.querySelectorAll('[data-icon]').forEach(item => { item.innerHTML = svg(item.dataset.icon); });
  const searchShortcut = document.querySelector('.search-button kbd');
  searchShortcut.textContent = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘ K' : 'Ctrl K';
  document.getElementById('global-search').setAttribute('aria-label', 'Поиск по разделам');

  function read(key) {
    if (storageFallback.has(key)) return storageFallback.get(key);
    try { return JSON.parse(localStorage.getItem(storagePrefix + key)); } catch { return null; }
  }

  function write(key, payload) {
    try {
      localStorage.setItem(storagePrefix + key, JSON.stringify(payload));
      storageFallback.delete(key);
    } catch {
      storageFallback.set(key, structuredClone(payload));
      document.getElementById('storage-alert').hidden=false;
    }
  }

  function announce(message) {
    clearTimeout(toastTimer);
    toast.hidden = false;
    toast.textContent = message;
    toastTimer = setTimeout(() => { toast.hidden = true; }, 3500);
  }

  function closeNav() {
    sidebar.classList.remove('open');
    menuToggle.setAttribute('aria-expanded', 'false');
  }

  function navMarkup(active) {
    return groups.map(([label, ids],i) => {
      const current = ids.includes(active);
      const links = ids.map(id =>
        `<a class="nav-link" href="#${id}"${id===active?' aria-current="page"':''}>${mark(pages[id].icon)}${text(pages[id].nav)}</a>`).join('');
      if (!i || label==='База знаний') return `<div class="nav-group"><p class="nav-title">${label}</p>${links}</div>`;
      return `<details class="nav-group" ${current?'open':''}><summary>${mark('chevron')}${label}<small>${ids.length}</small></summary>${links}</details>`;
    }).join('');
  }

  function pageHeader(page, subtitle, action = '') {
    return `<div class="page-head"><div><p class="eyebrow">${page.group}</p><h1>${page.name}</h1><p>${subtitle}</p></div>${action}</div>`;
  }

  function field(def, value, rowIndex, rowLabel) {
    const id = rowIndex === undefined ? `field-${def.key}` : `field-${rowIndex}-${def.key}`;
    const label = rowIndex === undefined ? def.label : `${rowLabel}, строка ${rowIndex + 1}`;
    const prop = `id="${id}" name="${text(def.key)}"${rowIndex === undefined ? '' : ` aria-label="${text(label)}" data-row="${rowIndex}"`}`;
    let input = def.options
      ? `<select ${prop}>${def.options.map(([key, name]) => `<option value="${text(key)}"${String(key) === String(value) ? ' selected' : ''}>${text(name)}</option>`).join('')}</select>`
      : `<input ${prop} type="text" inputmode="decimal" value="${text(value)}" autocomplete="off" spellcheck="false">`;
    if (def.multiline) input = `<textarea ${prop} spellcheck="false" maxlength="${spectrum.maxTextLength}">${text(value)}</textarea>`;
    const shell = `<div class="field-shell">${input}${def.unit ? `<span>${text(def.unit)}</span>` : ''}</div>`;
    return rowIndex === undefined
      ? `<div class="field${def.wide ? ' form-wide' : ''}"${def.mode ? ` data-mode="${def.mode}" data-mode-key="${def.modeKey || 'mode'}"` : ''}><div class="field-label"><label for="${id}">${text(label)}</label>${reference.hint(def.key,label)}</div>${shell}</div>`
      : shell;
  }

  function rowMarkup() {
    const { labels, fields, names, fixed, min = 1, max = 24 } = state.tool.rows;
    const data = state.raw.rows;
    const actions = (i) => `<td><button type="button" class="icon-button" data-action="delete-row" data-index="${i}" aria-label="Удалить строку ${i + 1}"${data.length <= min ? ' disabled' : ''}>${svg('trash')}</button></td>`;
    return `<div class="table-wrap"><table class="edit-table${fixed ? ' fixed' : ''}${fields.length >= 5 ? ' wide-table' : ''}"><thead><tr>${names ? '<th scope="col">Элемент</th>' : ''}${labels.map((label,j) => `<th scope="col">${text(label)} ${reference.hint(fields[j].key,label,true)}</th>`).join('')}${fixed ? '' : '<th scope="col" aria-label="Действия"></th>'}</tr></thead>
      <tbody>${data.map((row, i) => `<tr>${names ? `<th scope="row">${names[i]}</th>` : ''}${fields.map((def, j) => `<td>${field(def, row[def.key], i, labels[j])}</td>`).join('')}${fixed ? '' : actions(i)}</tr>`).join('')}</tbody></table></div>
      ${fixed ? '' : `<div class="form-actions"><button type="button" class="button" data-action="add-row"${data.length >= max ? ' disabled' : ''}>${mark('plus')}Добавить строку</button></div>`}`;
  }

  function tabButtons(pairs, current, action) {
    return `<div class="tabs">${pairs.map(([id, label]) => `<button type="button" class="tab-button" data-action="${action}" data-value="${text(id)}" aria-pressed="${id === current}">${text(label)}</button>`).join('')}</div>`;
  }

  function plotControls(id) {
    if (id === 'gear' || id === 'helical') {
      return {
        top: tabButtons([['pair', 'Пара'], ['pinion', 'Шестерня'], ['wheel', 'Колесо']], 'pair', 'gear-view'),
        bottom: `<div class="legend"><span><i></i>Шестерня</span><span><i></i>Колесо</span><span><i></i>Основные окружности</span></div>
          ${button('dxf', 'Экспорт DXF', 'download')}`
      };
    }
    if (id === 'motion') {
      return { top: '', bottom: `<div class="motion-controls">
        <button type="button" class="button" data-action="motion-play" aria-pressed="false">${mark('play')}Пуск</button>
        <input type="range" data-angle="theta" id="motion-angle" min="0" max="360" step="1" value="45" aria-label="Угол кривошипа">
        <output id="motion-degrees" for="motion-angle">45°</output>${reference.hint('theta','Угол кривошипа')}</div>` };
    }
    const views = tools[id].views;
    return { top: views ? tabButtons(views, views[0][0], 'chart-view') : '', bottom: '' };
  }

  function sectionHeading(icon, title) { return `<h2>${mark(icon)}${title}</h2>`; }

  function renderGuide() {
    state = { id:'guide', mode:'tools', query:'', category:'' };
    main.innerHTML=window.SoftneerStart.markup({tools,mark,groups,text,tabButtons,guide,read});
    main.querySelector('#guide-query').addEventListener('input',event=>{state.query=event.target.value;renderGuideList()});
    main.querySelector('#guide-group').addEventListener('change',event=>{state.category=event.target.value;renderGuideList()});
    renderGuideList();
  }

  function renderGuideList() {
    main.querySelector('#guide-group').hidden=state.mode!=='tools';
    if(state.mode==='tools'){
      window.SoftneerStart.list({main,groups,tools,mark,text,matches,guide,state,read});
      return;
    }
    const isCases = state.mode==='cases';
    const items = (isCases?guide.cases:guide.list).filter(row=>{
      const ids = row.ids || [row.id];
      return matches([row.code,row.title,row.scope,...ids.map(id=>tools[id].name)].join(' '),state.query);
    });
    main.querySelector('#guide-caption').textContent = isCases ?
      'Проверяются только указанные величины. Остальные параметры могут быть иллюстративными. Примеры открываются отдельно от проекта.' :
      'В каждой группе указано, какую часть задачи решает Softneer. Код обозначает семейство примеров, а не соответствие всей методике.';
    main.querySelector('#guide-list').innerHTML = items.length ? items.map(row=>{
      const ids=row.ids||[row.id];
      const examples=isCases?[]:guide.cases.filter(c=>c.code===row.code);
      const note=isCases?row.checks.map(([s,v])=>s+' · '+format(v,6)).join('  /  '):row.scope;
      return `<article class="guide-row panel"><span class="code-chip">${row.code}</span>
        <div><h2>${text(row.title||tools[ids[0]].nav)}</h2><p>${text(note)}</p>
          ${isCases?'':`<div class="guide-links">${ids.slice(1).map(id=>`<a href="#${id}">${text(tools[id].nav)}</a>`).join('')}
            ${examples.map(c=>`<a href="#${c.id}/${c.key}">Пример · ${text(c.title)}</a>`).join('')}</div>`}</div>
        <a class="button" href="#${ids[0]}${isCases?'/'+row.key:''}">${isCases?'Пример':'Расчёт'}${mark('chevron')}</a></article>`;
    }).join(''):'<p class="empty">Совпадений нет. Измените запрос или выберите все группы.</p>';
  }

  function showReference(result) {
    const c=state.example;
    if(!c) return;
    const host=main.querySelector('#check-results');
    host.innerHTML=result?table(['Проверяемая величина','В примере','Сейчас','Разность'],
      c.checks.map(([label,expected,get])=>{
        const current=get(result),diff=current-expected;
        return [label,format(expected,7),format(current,7),Math.abs(diff)<1e-10?'0':format(diff,8)];
      })):'';
    main.querySelector('[data-action=use-example]').disabled=!result;
  }

  function renderTool(id, example) {
    viewport?.destroy();viewport=null;manual.close();
    studio?.destroy(); studio=null;
    const tool = tools[id];
    const defaults = defaultInput(tool);
    const saved = example ? structuredClone(example.input) : read(id);
    const raw = { ...defaults, ...(saved && typeof saved === 'object' ? saved : {}) };
    if (tool.rows && !validRowCount(raw.rows, tool.rows)) raw.rows = defaults.rows;
    const [plotTitle, plotCaption] = tool.plot || captions[id];
    const controls = plotControls(id);
    const actions = [...(tool.actions || (id === 'gear' ? [['strength-transfer', 'Прочность зубьев', 'gear']] : []))];
    if (id === 'gear' || id === 'helical') actions.push(['mesh-transfer', 'Волнистость зубьев', 'activity']);
    if (id === 'gear' || id === 'helical') actions.push(['fit-transfer','Межосевое и зазор','ruler']);
    if (id === 'tooth' || id === 'spectrum') actions.push(['life-transfer', 'Передать в ресурс зубьев', 'activity']);
    if(id==='shaft'&&!example)actions.push(['support-a','Подбор опоры A','bearing'],['support-b','Подбор опоры B','bearing']);
    if (example) {
      // Keep example experiments separate until the user applies them.
      for (let i=actions.length-1;i>=0;i--) if (actions[i][0].endsWith('-transfer')) actions.splice(i,1);
    }
    state = { id, tool, raw, example, view: tool.views?.[0]?.[0] ?? 'pair', theta: raw.theta??45, playing: false };
    main.innerHTML = `<div class="page calc-page">
      <div class="calc-title"><h1>${text(tool.name)}</h1>${button('manual','Справка · F1','book')}</div>
      <div class="calc-toolbar">${id==='motion'?'<a class="button" href="#motion">Конструктор схем</a><button class="button" data-action="to-scheme">Перенести геометрию в схему</button>':''}${button('calculate','Рассчитать · F5','play')}${button('study', 'Серия расчётов', 'activity')}
        ${example?'':button('variants', 'Сравнить варианты', 'layers')}
        ${button('html', 'Отчёт для печати', 'download')}${button('report', 'JSON', 'download')}
        ${example?'':stations.pages.filter(p=>p.id===id||(id==='sizing'&&p.key==='gearDesign')).map(p=>'<a class="button station-link" href="#'+p.route+'">'+text(p.title)+'</a>').join('')}
        ${!example&&['gearlife','assembly','spline','involuteSpline'].includes(id)?'<a class="button" href="#spectrum/cycle">Общий цикл</a>':''}</div>
      ${example?`<section class="panel reference-box">
        <div class="panel-head"><h2><span class="code-chip">${example.code}</span>${text(example.title)}</h2>
          <div class="guide-links"><a href="#guide">Все примеры</a><a href="#${id}">К своим данным</a>
          ${button('use-example','Заменить данные раздела','layers')}</div></div>
        <div class="table-wrap" id="check-results"></div>
        <p>Изменения примера хранятся до выхода из него. Сравнение относится только к строкам таблицы. Для прочих полей могли использоваться значения по умолчанию.</p></section>`:''}
      <div class="workspace${tool.studio ? ' interactive' : ''}${tool.wide ? ' wide-form' : ''}">
        <section class="panel">
          <div class="panel-head">${sectionHeading('input', 'Исходные данные')}
            ${tool.rows&&tool.fields.length?'<button type="button" class="button" data-jump>Таблица ↓</button>':''}
            ${button('reset', 'Сброс', 'refresh')}</div>
          <div class="panel-body">
            <form id="parameters" novalidate>
              ${id==='network'?`<div class="system-picker">
                <label for="system-select">Схема связей</label>
                <select id="system-select" class="button">${guide.systems.map(v=>`<option value="${v.key}">${v.title}</option>`).join('')}</select>
                ${button('load-system','Подставить схему','branch')}
              </div>`:''}
              <div class="form-grid">${tool.fields.map(def => field(def, raw[def.key])).join('')}</div>
              ${tool.fileField ? `<div class="form-actions">${button('series-open', 'Открыть CSV', 'upload')}<input id="series-file" type="file" accept=".csv,.tsv,.txt,text/plain,text/csv" hidden></div>` : ''}
              ${id === 'pump' ? '<div class="linked-note" id="linked-note" hidden></div>' : ''}
              ${tool.rows ? `<div id="row-editor">${rowMarkup()}</div>` : ''}
              <p class="form-note">${tool.note}</p>
              <div class="form-actions"><button class="button primary" type="submit">${mark('activity')}Рассчитать</button>
                ${id === 'gearbox' ? '<select class="button" id="transfer-stage" aria-label="Ступень для передачи данных"></select>' : ''}
                ${id === 'sizing' ? '<select class="button" id="transfer-candidate" aria-label="Вариант для передачи данных"></select>' : ''}
                ${actions.map(([action, label, icon]) => button(action, label, icon, 'transfer-button')).join('')}</div>
            </form>

          </div>
        </section>
        <section class="panel plot-panel"><div class="panel-head plot-head">${sectionHeading(tool.icon, plotTitle)}
          ${hasScene(id)?'<button type="button" class="button dimension" data-dimension aria-pressed="false">'+mark('cube')+'3D · Модель</button>':''}</div>
          <div class="plane">${controls.top?'<div class="switches">'+controls.top+'</div>':''}
          ${tool.studio ? '<div id="studio"></div>' : `<div class="plot"><div class="plot-tag">${plotCaption}</div><canvas id="plot" role="img" aria-label="${plotTitle}"></canvas></div>`}
          ${controls.bottom ? `<div class="plot-footer">${controls.bottom}</div>` : ''}
          </div>${hasScene(id)?window.SoftneerViewport.markup():''}
        </section>
      </div>
      <section class="panel detail">
        <div class="result-head">
          <button data-result="summary" aria-pressed="true">Результаты</button>
          <button data-result="details" aria-pressed="false">Подробно</button>
          <button data-result="notice" aria-pressed="false">Сообщения <b></b></button>
          <button data-result="method" aria-pressed="false">Методика</button>
        </div>
        <div class="notice" id="calc-notice" role="status"></div>
        <div class="metrics" id="metrics" aria-label="Основные результаты"></div>
        <div class="panel-body">
          <div class="table-wrap" id="details"></div>
          <p class="method"><strong>Как читать результат</strong><br>${text(reference.interpretation[id])}<br><br><strong>Метод расчёта</strong><br>${tool.method}${tool.sources.length ? ' ' + links(tool.sources) : ''}</p>
        </div>
      </section>
    </div>`;
    main.querySelector('#parameters').addEventListener('submit', event => {
      event.preventDefault();
      if (evaluate()) announce('Расчёт обновлён');
    });
    if(id==='motion')showMotionAngle(state.theta);
    if(!example) {
      const recent = read('recent');
      write('recent',[id,...(Array.isArray(recent)?recent:[]).filter(key=>key!==id)].slice(0,5));
    }
    if(tool.studio) studio=tool.studio(main.querySelector('#studio'), {
      get:()=>state,update:updateModel,transfer:transferTo
    });
    if(id==='network')syncTemplate();
    if(hasScene(id))viewport=window.SoftneerViewport.mount(main.querySelector('.plot-panel'),()=>state,freezeModel,angle=>{
      showMotionAngle(angle);
      evaluate({frame:true,fromScene:true});
      if(!state.example)write('motion',state.raw);
    });
    bench.bind(main,tool,reference);
    evaluate();
    if((id==='gear'||id==='helical')&&!example&&state.profiles.pinion&&state.profiles.wheel)main.querySelector('[data-dimension]').click();
    if(studio)return;
    const canvas = main.querySelector('#plot');
    if ('ResizeObserver' in window) {
      resizeObserver = new ResizeObserver(redrawPlot);
      resizeObserver.observe(canvas);
    }
  }

  function parseDraft(tool,raw,id) {
    return project.parseDraft(tool,raw,id);
  }

  function syncTemplate() {
    const {rows,input,output}=parseDraft(state.tool,state.raw,state.id);
    const match=guide.systems.find(s=>input===1 && output===s.output && s.rows.length===rows.length &&
      s.rows.every((row,i)=>Object.entries(row).every(([k,v])=>v===rows[i][k])));
    const picker=main.querySelector('#system-select');
    if(!picker.querySelector('option[value=""]'))picker.prepend(new Option('Своя схема · выбрать шаблон',''));
    picker.value=match?.key||'';
    main.querySelector('[data-action=load-system]').disabled=!match;
  }

  function updateModel(patch,replace=false) {
    if(!state.tool)return;
    state.raw=replace?patch:{...state.raw,...patch};
    if(state.id==='motion') showMotionAngle(state.raw.theta??45);
    for(const f of state.tool.fields) {
      const el=document.getElementById('field-'+f.key);
      if(el && String(state.raw[f.key])!==el.value)el.value=state.raw[f.key];
    }
    if(state.tool.rows && Object.hasOwn(patch,'rows'))main.querySelector('#row-editor').innerHTML=rowMarkup();
    if(state.id==='network')syncTemplate();
    if(!state.example)write(state.id,state.raw);
    evaluate();
  }

  function stationTransfer(id,patch){
    const raw={...defaultInput(tools[id]),...read(id),...patch};
    tools[id].calc(parseDraft(tools[id],raw,id));
    write(id,raw);
    location.hash=stations.standalone(id);
    announce('Данные скопированы. Проверьте остальные исходные параметры.');
  }

  function transferTo(id,patch){
    if(!Object.hasOwn(tools,id))return;
    write(id,{...defaultInput(tools[id]),...read(id),...patch});
    location.hash=id;
    announce('Исходные данные переданы. Проверьте остальные параметры расчёта.');
  }

  function updateModes() {
    main.querySelectorAll('[data-mode]').forEach(field => {
      field.hidden = field.dataset.mode !== state.raw[field.dataset.modeKey];
    });
    const note = main.querySelector('#linked-note');
    if (note) {
      const network = state.raw.linkedNetwork;
      note.hidden = state.raw.system !== 'network' || !network;
      if (!note.hidden) note.textContent = `Зафиксировано участков: ${network.rows.length}. ν = ${format(network.viscosity, 4)} мм²/с. Для обновления повторно передайте сеть.`;
    }
  }

  function evaluate({ frame = false, fromScene = false } = {}) {
    const { tool, id } = state;
    if (!tool) return false;
    const input = parseDraft(tool,state.raw,id);
    let result = null;
    let error = '';
    const profiles = {};
    if (!frame) updateModes();
    try {
      result = tool.calc(input);
    } catch (failure) {
      error = failure.message || 'Проверьте параметры.';
    }
    const warnings = [...(result?.warnings || [])];
    if (result && (id === 'gear' || id === 'helical')) {
      for (const key of ['pinion', 'wheel']) {
        try {
          profiles[key] = E.gearOutline(result[key], result.alpha);
        } catch {
          warnings.push(`Профиль ${key === 'pinion' ? 'шестерни' : 'колеса'} недоступен для выбранных параметров.`);
        }
      }
    }
    if (result && id === 'spline' && result.margin < 1) warnings.push('Среднее давление превышает указанное допускаемое значение.');
    state.input = input;
    state.result = result;
    state.profiles = profiles;
    state.metrics = result ? tool.metrics(result) : [];
    const notice = main.querySelector('#calc-notice');
    if (!frame || notice.textContent !== (error || warnings.join(' '))) {
      notice.classList.toggle('error', Boolean(error));
      notice.textContent = error || warnings.join(' ');
    }
    showReference(result);
    renderMetrics(result ? state.metrics : emptyMetrics());
    if (!frame || !state.playing) {
      main.querySelector('#details').innerHTML = result ? detailsMarkup(id, result, input) : '<p class="empty">Исправьте входные параметры, чтобы получить результаты.</p>';
    }
    updateButtons();
    if(!fromScene)viewport?.refresh();
    bench.status(main,error,warnings);
    redrawPlot();
    return Boolean(result);
  }

  function emptyMetrics() {
    try {
      const raw = defaultInput(state.tool);
      const example = state.tool.calc({ ...raw, theta: 45 });
      return state.tool.metrics(example).map(item => ({ ...item, value: '—' }));
    } catch { return []; }
  }

  function renderMetrics(metrics) {
    const host = document.getElementById('metrics');
    if (host.children.length !== metrics.length) {
      host.innerHTML = metrics.map(item => `<div class="metric">
        <span class="metric-icon" data-icon="${item.icon}">${svg(item.icon)}</span>
        <span class="metric-label">${text(item.label)}</span>
        <span class="metric-value"></span><span class="metric-unit">${text(item.unit)}</span></div>`).join('');
    }
    metrics.forEach((item, index) => {
      host.children[index].querySelector('.metric-label').textContent=item.label;
      host.children[index].querySelector('.metric-unit').textContent=item.unit||'';
      host.children[index].querySelector('.metric-value').textContent = format(item.value, item.digits);
    });
  }

  function table(headings, rows) {
    return `<table class="data-table"><thead><tr>${headings.map((name, i) => `<th scope="col"${i ? ' class="num"' : ''}>${text(name)}</th>`).join('')}</tr></thead>
      <tbody>${rows.map(row => `<tr>${row.map((value, i) => `<td${i ? ' class="num"' : ''}>${text(typeof value === 'number' ? format(value, 5) : value)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  }

  function detailsMarkup(id, r, input) {
    if (state.tool.detail) {
      const detail = state.tool.detail(r, input);
      return (Array.isArray(detail) ? detail : [detail]).map(grid =>
        `${grid.title ? `<h3 class="detail-heading">${text(grid.title)}</h3>` : ''}${table(grid.headings, grid.rows)}`).join('');
    }
    switch (id) {
      case 'gear': {
        const pairRows = [
          ['Делительный диаметр d, мм', 'radius'], ['Основной диаметр dᵦ, мм', 'base'],
          ['Диаметр вершин dₐ, мм', 'tip'], ['Диаметр впадин d_f, мм', 'root']
        ].map(([name, key]) => [name, 2 * r.pinion[key], 2 * r.wheel[key]]);
        return table(['Параметр', 'Шестерня', 'Колесо'], [...pairRows,
          ['Частота вращения, об/мин', input.rpm, r.outputRpm],
          ['Радиальная сила, Н', r.fr, r.fr], ['Окружная скорость, м/с', r.pitchSpeed, r.pitchSpeed]]);
      }
      case 'fits':
        return table(['Параметр', 'Отверстие', 'Вал'], [
          ['Нижнее отклонение, мкм', r.hole[0], r.shaft[0]], ['Верхнее отклонение, мкм', r.hole[1], r.shaft[1]],
          ['Наименьший размер, мм', r.holeLimits[0], r.shaftLimits[0]], ['Наибольший размер, мм', r.holeLimits[1], r.shaftLimits[1]]
        ]);
      case 'fatigue':
        return table(['Ступень', 'Циклы nᵢ', 'Ресурс Nᵢ', 'nᵢ/Nᵢ'],
          input.rows.map((row, i) => [i + 1, row.cycles, row.capacity, format(r.contributions[i], 8)]));
      case 'stack':
        return table(['Звено', 'Знак', 'Мин., мм', 'Макс., мм'],
          input.rows.map((row, i) => [i + 1, row.sign > 0 ? '+' : '−', row.nominal + row.lower, row.nominal + row.upper]));
      case 'spline':
        return table(['Параметр', 'Значение'], [['Окружная нагрузка, Н', r.force], ['Рабочая площадь, мм²', r.area],
          ['Допускаемое давление, МПа', input.allowed], ['Среднее давление, МПа', r.pressure]]);
      case 'bearing':
        return table(['Параметр', 'Значение'], [['Базовая надёжность', '90%'], ['Превышение требуемого ресурса, раз', r.hours / input.target],
          ['Отношение C/P', input.dynamic / input.load]]);
      case 'hydraulic':
        return table(['Параметр', 'Значение'], [['Полная площадь поршня, мм²', Math.PI * input.bore ** 2 / 4],
          ['Площадь штока, мм²', Math.PI * input.rod ** 2 / 4], ['Активная площадь, мм²', r.area]]);
      case 'motion':
        return table(['Параметр', 'Значение'], [['Минимум x, мм', input.rod - input.radius], ['Максимум x, мм', input.rod + input.radius]]);
      default: return '';
    }
  }

  function redrawPlot() {
    if(studio){studio.render(state);return;}
    const canvas = document.getElementById('plot');
    if (!canvas || !state.tool || !canvas.clientWidth) return;
    if (state.id==='variable' && state.result && state.view==='shape') {
      Draw.centrodes(canvas,state.result.centrodes,state.input.a);
      return;
    }
    const chart = state.result && state.tool.chart?.(state.result, state.input, state.view);
    if (chart) Draw.chart(canvas, chart);
    else Draw.plot(canvas, state.id, state.result, state.input, { ...state, emptyPlot: Boolean(state.result && state.tool.chart) });
  }

  function updatePicker(id, count, label) {
    const picker = main.querySelector(id);
    if (!picker) return;
    picker.disabled = count === 0;
    if (picker.options.length === count) return;
    const prior = Number(picker.value);
    picker.replaceChildren(...Array.from({ length: count }, (_, i) => new Option(`${label} ${i + 1}`, i + 1)));
    if (count) picker.value = Math.min(prior || (id === '#transfer-stage' ? count : 1), count);
  }

  function updateButtons() {
    const report = main.querySelector('[data-action=report]');
    if (report) report.disabled = !state.result;
    main.querySelectorAll('.calc-toolbar .button:not([data-action=calculate]):not([data-action=variants])').forEach(el=>{el.disabled=!state.result;});
    main.querySelectorAll('.transfer-button').forEach(button => { button.disabled = !state.result; });
    const driveOpen=main.querySelector('[data-action=drive-open]');
    if(driveOpen && state.result?.pressureReserve<0)driveOpen.disabled=true;
    updatePicker('#transfer-stage', state.result?.stages?.length ?? 0, 'Ступень');
    updatePicker('#transfer-candidate', state.result?.candidates?.length ?? 0, 'Вариант');
    const sizing = main.querySelector('[data-action=sizing-transfer]');
    if (sizing) sizing.disabled = !state.result?.candidates?.length;
    const dxf = main.querySelector('[data-action=dxf]');
    if (dxf) dxf.disabled = state.view === 'pair' ? !state.profiles.pinion || !state.profiles.wheel : !state.profiles[state.view];
  }

  function download(payload, name, mime) {
    const blob = payload instanceof Blob ? payload : new Blob([payload], { type: mime });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = name;
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }

  function freezeModel(){
    viewport?.stop();
    mechanism?.stop();
    if(state.id==='motion'&&state.tool&&!state.example)write('motion',state.raw);
    if(state.playing)stopMotion();
    studio?.stop?.();
  }

  function exportProject() {
    freezeModel();
    const data = Object.fromEntries(Object.entries(tools).map(([id, tool]) => [id, { ...defaultInput(tool), ...read(id) }]));
    const current = Object.hasOwn(tools, state.id) ? state.id : 'assembly';
    const variants=Object.fromEntries(Object.keys(tools).map(id=>[id,read('variants.'+id)]).filter(([,v])=>v?.length));
    const kinematics=mechanism?.snapshot()??read('kinematics')??undefined;
    const motionView=mechanism?'editor':'crank';
    const json=JSON.stringify({format:'softneer-project',version:1,current,calculations:data,variants,kinematics,motionView,extensions:stations.encode(read),section:state.section||null},null,2);
    if(new Blob([json]).size>24*1024*1024) return announce('Проект больше 24 МБ. Удалите лишние варианты с временными рядами.');
    download(json, 'project.softneer.json', 'application/json');
  }

  async function importProject(file) {
    try {
      if (file.size > 24 * 1024 * 1024) throw new Error('Файл проекта превышает 24 МБ.');
      const data = JSON.parse(await file.text());
      const drafts=project.decode(data,tools);
      const additional=data.extensions===undefined?[]:stations.decode(data.extensions);
      const scheme=data.kinematics===undefined?null:SoftneerMechanism.normalize(data.kinematics);
      freezeModel();
      for(const [key,value] of additional)write(key,value);
      if(scheme)write('kinematics',scheme);
      drafts.forEach(([id,draft,saved])=>{
        write(id,draft);
        if(data.variants)write('variants.'+id,saved);
      });
      const current = Object.hasOwn(tools, data.current) ? data.current : drafts[0][0];
      const section=stations.pages.find(p=>p.route===data.section&&p.id===current);
      const path=section?.route??(current==='motion'&&(!scheme||data.motionView==='crank')?'motion/crank':stations.standalone(current));
      if (location.hash === '#' + path) route();
      else location.hash = path;
      announce(`Загружены исходные данные разделов: ${drafts.length}.`);
    } catch (error) {
      announce(error instanceof SyntaxError ? 'Файл проекта не содержит корректный JSON.' : error.message);
    }
  }

  function report() {
    if (!state.result) return;
    const { input, metrics, result, tool, id } = state;
    const clean = Object.fromEntries(Object.entries(result).filter(([key]) => !['warnings'].includes(key)));
    const report = {
      version: '1.1.0', versionMethod: 1, module: id, name: tool.name,
      createdAt: new Date().toISOString(),
      comparison: state.example?.checks.map(([name,reference,get])=>({name,reference,current:get(result),difference:get(result)-reference})),
      input,
      inputUnits: Object.fromEntries(tool.fields.filter(item => item.unit && item.key in input).map(item => [item.key, item.unit])),
      rowLabels: tool.rows?.labels, rowNames: tool.rows?.names, assumptions: tool.note,
      metrics: metrics.map(({ label, value, unit }) => ({ label, value, unit })), details: clean,
      messages: document.getElementById('calc-notice').textContent,
      method: tool.method, interpretation: reference.interpretation[id], sources: tool.sources.map(([name, url]) => ({ name, url }))
    };
    const json = JSON.stringify(report, (key, value) => value === Infinity ? 'Infinity' : value, 2);
    download(json, `softneer-${id}.json`, 'application/json');
    announce('Отчёт подготовлен');
  }

  function exportDxf() {
    if (!state.result) return;
    const { view, profiles, result } = state;
    const section = state.id === 'helical' ? 'helical-' : '';
    const filename = `softneer-${section}${view}-z${result.pinion.z}-${result.wheel.z}.dxf`;
    const outlineName = 'Softneer transverse reference involute, simplified root transition';
    if (view === 'pair') {
      if (!profiles.pinion || !profiles.wheel) return;
      const angle = Math.PI - Math.PI / result.wheel.z;
      const wheel = profiles.wheel.map(([x, y]) => [
        result.center + x * Math.cos(angle) - y * Math.sin(angle), x * Math.sin(angle) + y * Math.cos(angle)
      ]);
      download(E.gearDxf(profiles.pinion, outlineName, wheel), filename, 'application/dxf');
    } else if (profiles[view]) {
      download(E.gearDxf(profiles[view], outlineName), filename, 'application/dxf');
    }
  }

  function showMotionAngle(angle) {
    state.theta = state.raw.theta = angle;
    const slider = main.querySelector('#motion-angle');
    const degrees = main.querySelector('#motion-degrees');
    if (slider) slider.value = Math.round(angle);
    if (degrees) degrees.value = `${Math.round(angle)}°`;
  }

  function setMotionAngle(angle) {
    showMotionAngle(angle);
    if(!state.playing)write('motion',state.raw);
    evaluate({frame:true});
  }

  function stopMotion() {
    if (state.playing && state.id==='motion')write('motion',state.raw);
    if (motionFrame !== undefined) cancelAnimationFrame(motionFrame);
    motionFrame = undefined;
    state.playing = false;
    const control = main.querySelector('[data-action=motion-play]');
    if (control) {
      control.innerHTML = mark('play') + 'Пуск';
      control.setAttribute('aria-pressed', 'false');
    }
  }

  function playMotion() {
    if (state.playing) { stopMotion(); return; }
    if (!state.result || state.input.rpm <= 0) {
      announce('Задайте положительные обороты для анимации');
      return;
    }
    state.playing = true;
    let last = performance.now();
    const control = main.querySelector('[data-action=motion-play]');
    control.innerHTML = mark('pause') + 'Пауза';
    control.setAttribute('aria-pressed', 'true');
    function move(now) {
      if (state.id !== 'motion' || !state.playing || !state.result || state.input.rpm <= 0) { stopMotion(); return; }
      if (now - last >= 20) {
        setMotionAngle((state.theta + (now - last) * state.input.rpm * 0.006) % 360);
        last = now;
      }
      motionFrame = requestAnimationFrame(move);
    }
    motionFrame = requestAnimationFrame(move);
  }

  function renderHandbook(target) {
    const topics = [...new Set(articles.map(article => article.subject))];
    const selected = articles.find(article => article.id === target);
    state = { id: 'handbook', category: 'all', query: '', focusArticle: selected?.id };
    main.innerHTML = `<div class="page">
      ${pageHeader(extras.handbook, 'Методики, формулы и ссылки на ГОСТ, ISO и DIN.')}
      <div class="filterbar"><input class="inline-search" id="filter-input" aria-label="Поиск по справочнику" placeholder="Тема, термин или стандарт">
        ${tabButtons([['all', 'Все темы'], ...topics.map(topic => [topic, topic])], 'all', 'filter')}</div>
      <div class="card-grid" id="listing"></div>
    </div>`;
    renderArticles();
    if (selected) requestAnimationFrame(() => document.getElementById(`article-${selected.id}`)?.scrollIntoView({ block: 'center' }));
  }

  function renderArticles() {
    const entries = articles.filter(article => (state.category === 'all' || state.category === article.subject)
      && matches([article.title, article.subject, article.intro, ...article.steps, ...article.refs.map(ref => ref[0])].join(' '), state.query));
    main.querySelector('#listing').innerHTML = entries.length ? entries.map(article => `<article class="panel ref-card" id="article-${article.id}">
      <span class="standard-badge">${article.subject}</span><h2>${article.title}</h2><p>${article.intro}</p>
      <details${article.id === state.focusArticle ? ' open' : ''}><summary>Открыть статью</summary>
        <ul>${article.steps.map(step => `<li>${step}</li>`).join('')}</ul>
        <p>${links(article.refs)}</p>
        ${article.route ? `<p><a href="#${article.route}">Перейти к расчёту</a></p>` : ''}
      </details></article>`).join('') : '<p class="empty">Статьи по этим условиям не найдены.</p>';
  }

  function openCatalogDatabase() {
    if (!catalogDatabase) {
      catalogDatabase = new Promise((resolve, reject) => {
        if (!window.indexedDB) { reject(new Error('Нет IndexedDB')); return; }
        const request = indexedDB.open('softneer.step', 1);
        request.onupgradeneeded = () => request.result.createObjectStore('parts', { keyPath: 'id' });
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
        request.onblocked = () => reject(new Error('Хранилище заблокировано другой копией приложения.'));
      });
    }
    return catalogDatabase;
  }

  async function catalogOperation(mode, callback) {
    const database = await openCatalogDatabase();
    return new Promise((resolve, reject) => {
      const transaction = database.transaction('parts', mode);
      const request = callback(transaction.objectStore('parts'));
      transaction.oncomplete = () => resolve(request?.result);
      transaction.onabort = () => reject(transaction.error || new Error('Операция прервана'));
      transaction.onerror = () => reject(transaction.error);
    });
  }

  function renderCatalog(target) {
    const specific = CAD.catalog.find(item => item.id === target);
    state = { id: 'catalog', category: specific?.group || 'all', query: specific?.size || '' };
    const categories = [
      ['all', `Все (${CAD.catalog.length})`],
      ...Object.entries(CAD.groups).map(([id, group]) => [id, group.label]), ['own', 'Мои файлы']
    ];
    main.innerHTML = `<div class="page">
      ${pageHeader(extras.catalog, 'Номинальные модели для компоновки и собственные STEP-файлы.', button('import', 'Добавить STEP', 'upload', 'primary'))}
      <input type="file" id="step-input" accept=".step,.stp" multiple hidden>
      <div class="filterbar"><input class="inline-search" id="filter-input" aria-label="Поиск изделия" placeholder="Размер, обозначение или стандарт" value="${text(state.query)}">
        ${tabButtons(categories, state.category, 'filter')}</div>
      <div class="card-grid" id="listing"></div>
    </div>`;
    renderParts();
    if (!catalogReady) {
      catalogReady = catalogOperation('readonly', store => store.getAll()).then(records => {
        imported = records;
        if (state.id === 'catalog') renderParts();
      }).catch(() => { /* An unavailable IndexedDB can be replaced by session memory. */ });
    }
  }

  function renderParts() {
    const parts = state.category === 'own' ? [] : CAD.catalog.filter(part => (state.category === 'all' || part.group === state.category)
      && matches(`${part.title} ${part.size} ${part.standard}`, state.query));
    const own = state.category === 'all' || state.category === 'own'
      ? imported.filter(item => matches(item.name, state.query)) : [];
    const listing = main.querySelector('#listing');
    listing.innerHTML = parts.map(part => `<article class="panel catalog-card">
      <canvas data-part="${part.id}" role="img" aria-label="Модель ${text(part.title)} ${text(part.size)}"></canvas>
      <div class="panel-body"><span class="standard-badge">${text(part.standard)}</span>
        <h2>${text(part.title)} ${text(part.size)}</h2>
        <p class="dims">${Object.entries(part.dims).map(([key, value]) => `${key} ${format(value)}`).join(' · ')} мм</p>
        <p>${text(part.note)}</p>
        <div class="form-actions"><button type="button" class="button primary" data-action="part-download" data-value="${part.id}">${mark('download')}STEP</button>
          <a class="standard-badge" href="${text(part.url)}" target="_blank" rel="noopener noreferrer">Источник</a></div>
      </div></article>`).join('') + own.map(part => `<article class="panel catalog-card"><div class="panel-body">
      <span class="standard-badge">Мой файл</span><h2>${text(part.name)}</h2><p>${format(part.file.size / 1024, 1)} КБ</p>
      <div class="form-actions"><button type="button" class="button primary" data-action="own-download" data-value="${text(part.id)}">${mark('download')}STEP</button>
        <button type="button" class="icon-button" aria-label="Удалить ${text(part.name)} из каталога" data-action="own-delete" data-value="${text(part.id)}">${svg('trash')}</button></div>
      </div></article>`).join('');
    if (!parts.length && !own.length) listing.innerHTML = '<p class="empty">Для этих условий файлов нет.</p>';
    listing.querySelectorAll('canvas').forEach(canvas => Draw.catalogPreview(canvas, CAD.catalog.find(part => part.id === canvas.dataset.part)));
  }

  async function importSteps(files) {
    await catalogReady;
    let added = 0;
    let temporary = 0;
    let rejected = 0;
    for (const file of files) {
      try {
        const start = await file.slice(0, 1024).text();
        const end = await file.slice(Math.max(0, file.size - 1024)).text();
        if (!/\.st(e)?p$/i.test(file.name) || !/^\s*ISO-10303-21;/i.test(start) || !/END-ISO-10303-21;\s*$/i.test(end)) {
          rejected++;
          continue;
        }
        const id = typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
        const item = { id, name: file.name, file };
        try { await catalogOperation('readwrite', store => store.add(item)); }
        catch { item.temporary = true; temporary++; }
        imported.push(item);
        added++;
      } catch { rejected++; }
    }
    if (state.id === 'catalog' && added) {
      state.category = 'own';
      state.query = '';
      main.querySelector('#filter-input').value = '';
      main.querySelectorAll('[data-action=filter]').forEach(tab => tab.setAttribute('aria-pressed', String(tab.dataset.value === 'own')));
      renderParts();
    }
    announce([`Добавлено: ${added}.`, temporary ? `До закрытия вкладки: ${temporary}.` : '', rejected ? `Не распознано: ${rejected}.` : ''].filter(Boolean).join(' '));
  }

  async function deletePart(id) {
    const item = imported.find(record => record.id === id);
    if (!item) return;
    if (!item.temporary) {
      try { await catalogOperation('readwrite', store => store.delete(id)); }
      catch { announce('Не удалось удалить файл из хранилища'); return; }
    }
    imported = imported.filter(record => record.id !== id);
    if (state.id === 'catalog') renderParts();
    announce('Запись удалена из каталога');
  }

  function renderSearch() {
    const query = searchInput.value;
    const attachments = articles.map(article => ({
      title: article.title, group: article.subject, route: `handbook/${article.id}`,
      haystack: [article.title, article.subject, article.intro, ...article.steps, ...article.refs.map(ref => ref[0])].join(' ')
    }));
    const catalog = query.trim() ? CAD.catalog.map(part => ({
      title: `${part.title} ${part.size}`, group: part.standard, route: `catalog/${part.id}`,
      haystack: `${part.title} ${part.size} ${part.standard}`
    })) : [];
    const references=guide.list.flatMap(row=>row.ids.map(id=>({
      title:tools[id].name,group:row.code,route:id,haystack:row.code
    })));
    const shortcuts=stations.pages.map(p=>({title:p.title,route:p.route,group:pages[p.id].group,haystack:p.title+' '+pages[p.id].nav}));
    const entries = [...shortcuts,{title:'Конструктор кинематических схем',route:'motion',group:'ТММ',haystack:tools.motion.workspace+' '+tools.motion.nav},...(query.trim()?references:[]), ...Object.entries(pages).map(([id, page]) => ({
      title: page.name, group: page.group, route: id==='motion'?'motion/crank':stations.standalone(id), haystack: `${page.name} ${page.nav} ${page.subtitle || ''}`
    })), ...attachments, ...catalog].filter(item => matches(item.haystack, query)).slice(0, 14);
    document.getElementById('search-results').innerHTML = entries.length ? entries.map(item =>
      `<a class="search-hit" href="#${item.route}"><span>${text(item.title)}</span><small>${text(item.group)}</small></a>`).join('')
      : '<p class="empty">По этому запросу ничего не найдено.</p>';
  }

  function openSearch() {
    if (searchDialog.open) return;
    closeNav();
    searchInput.value = '';
    renderSearch();
    searchDialog.showModal();
    searchInput.focus();
  }

  function route() {
    const [path, target] = location.hash.slice(1).split('/');
    const id = Object.hasOwn(pages, path) ? path : 'guide';
    const page = pages[id];
    stopMotion();
    viewport?.destroy();viewport=null;manual.close();
    studio?.destroy(); studio=null;
    station?.destroy?.();station=null;
    mechanism?.destroy();mechanism=null;
    lab.close();
    if (resizeObserver) resizeObserver.disconnect();
    closeNav();
    nav.innerHTML = navMarkup(id);
    bench.tree(id,read,tools,text);
    const currentLink = nav.querySelector('[aria-current]');
    if (currentLink && currentLink.offsetWidth) {
      const top=currentLink.getBoundingClientRect().top;
      if (top<0 || top>sidebar.clientHeight-45) sidebar.scrollTop+=top-90;
    }
    breadcrumb.innerHTML = `<span>${page.group}</span><span>${svg('chevron')}</span><strong>${page.nav}</strong>`;
    document.title = `${page.name} | Softneer`;
    window.scrollTo(0, 0);
    const workspace=stations.pages.find(p=>p.route===location.hash.slice(1));
    if(workspace){
      state={id,section:workspace.route};
      const recent=read('recent');
      write('recent',[id,...(Array.isArray(recent)?recent:[]).filter(key=>key!==id)].slice(0,5));
      station=stations.mount(main,workspace,{read,write,download,announce,transfer:stationTransfer,tools,project});
    }
    else if (id === 'handbook') renderHandbook(target);
    else if (id === 'catalog') renderCatalog(target);
    else if (id === 'guide') renderGuide();
    else if(id==='motion'&&!target){
      state={id};
      document.title='Конструктор кинематических схем | Softneer';
      mechanism=SoftneerKinematicEditor.mount(main,{
        saved:read('kinematics'),save:m=>write('kinematics',m),announce,download,fromCrank:pendingCrank
      });
      pendingCrank=null;
    }
    else renderTool(id, guide.cases.find(c=>c.id===id&&c.key===target));
  }

  function handleAction(control) {
    const { action, value, index } = control.dataset;
    if(['study','variants','html','report'].includes(action))freezeModel();
    switch (action) {
      case 'calculate':
        freezeModel();
        if(evaluate())announce('Расчёт обновлён');
        break;
      case 'manual':manual.open();break;
      case 'load-system': {
        if (state.id!=='network') break;
        const template=guide.systems.find(v=>v.key===main.querySelector('#system-select').value);
        if (!template) break;
        const previous=structuredClone(state.raw);
        const data={...state.raw,input:1,output:template.output,rows:structuredClone(template.rows)};
        write('network',data);
        resizeObserver?.disconnect();
        renderTool('network');
        state.beforeTemplate=previous;
        main.querySelector('#system-select').value=template.key;
        main.querySelector('.system-picker').insertAdjacentHTML('beforeend',button('undo-system','Вернуть прежнюю схему','refresh'));
        announce('Схема заменена. Проверьте скорости и нагрузку.');
        break;
      }
      case 'undo-system':
        if (state.id==='network' && state.beforeTemplate) {
          write('network',state.beforeTemplate);
          resizeObserver?.disconnect();
          renderTool('network');
        }
        break;
      case 'guide-tab':
        state.mode=value;
        main.querySelectorAll('[data-action=guide-tab]').forEach(tab=>tab.setAttribute('aria-pressed',String(tab===control)));
        renderGuideList();
        break;
      case 'use-example':
        if (state.example && state.result) {
          write(state.id,state.raw);
          location.hash=state.id;
          announce('Данные примера сохранены в расчёте');
        }
        break;
      case 'reset': {
        const id = state.id;
        stopMotion();
        if (!state.example) write(id, defaultInput(state.tool));
        resizeObserver?.disconnect();
        renderTool(id,state.example);
        main.querySelector('[data-action=reset]').focus();
        break;
      }
      case 'drive-open':
        if(state.id==='circuit' && state.result?.pressureReserve>=0){
          transferTo('assembly',{rpm:state.result.motor.motorSpeed,power:state.result.motor.useful});
          announce('На вход переданы обороты и мощность. Согласуйте передаточное число и КПД сборки.');
        }
        break;
      case 'line-open':
        if(state.id==='circuit' && state.result) {
          const {density,viscosity,rows}=state.input;
          transferTo('pipeline',{density,viscosity,rows,mode:'flow',flow:state.result.motor.q,staticHead:0});
        }
        break;
      case 'study': lab.series(); break;
      case 'variants': lab.variants(); break;
      case 'html': lab.reportHTML(); break;
      case 'report': report(); break;
      case 'dxf': exportDxf(); break;
      case 'centrodes': {
        if (!state.result?.centrodes) break;
        const [p,q] = state.result.centrodes;
        download(E.gearDxf(p, 'Softneer pitch curves only', q),'softneer-centrodes.dxf','application/dxf');
        break;
      }
      case 'strength-transfer':
      case 'shaft-transfer':
      case 'pump-transfer':
      case 'mesh-transfer':
      case 'sizing-transfer':
      case 'fit-transfer':
      case 'life-transfer':
      case 'spectrum-strength': transfer(action); break;
      case 'series-open': main.querySelector('#series-file').click(); break;
      case 'spectrum-csv': exportSpectrum(); break;
      case 'chart-view':
      case 'gear-view':
        state.view = value;
        main.querySelectorAll(`[data-action=${action}]`).forEach(tab => tab.setAttribute('aria-pressed', String(tab === control)));
        updateButtons();
        redrawPlot();
        break;
      case 'add-row':
      case 'delete-row': {
        if (action === 'add-row') {
          state.raw.rows.push(Object.fromEntries(state.tool.rows.fields.map(item => [item.key, item.value])));
        } else {
          state.raw.rows.splice(Number(index), 1);
        }
        if (!state.example) write(state.id, state.raw);
        main.querySelector('#row-editor').innerHTML = rowMarkup();
        if(state.id==='network')syncTemplate();
        evaluate();
        const rowIndex = action === 'add-row' ? state.raw.rows.length - 1 : Math.min(Number(index), state.raw.rows.length - 1);
        main.querySelector(`[data-row="${rowIndex}"]`)?.focus();
        break;
      }
      case 'support-a':
      case 'support-b': {
        if(!state.result||state.id!=='shaft')break;
        const fr=(action==='support-a'?state.result.fa:state.result.fb)/1000;
        try{
          const {diameter,rpm}=state.input;
          write('bearingPicker',SoftneerBearingPicker.fromShaft(read('bearingPicker'),{diameter,rpm,fr}));
          location.hash='bearing';
          announce('Переданы диаметр вала, обороты и радиальная реакция. Осевая сила принята равной нулю.');
        }catch(e){announce(e.message);}
        break;
      }
      case 'to-scheme': {
        freezeModel();
        if(!state.result){announce('Сначала исправьте данные механизма.');break;}
        const {radius,rod}=state.input;
        try{
          pendingCrank=SoftneerMechanism.normalize(SoftneerMechanism.presets.crank(radius,rod,state.theta));
          location.hash='motion';
        }catch(e){announce(e.message);}
        break;
      }
      case 'motion-play': playMotion(); break;
      case 'filter':
        state.category = value;
        main.querySelectorAll('[data-action=filter]').forEach(tab => tab.setAttribute('aria-pressed', String(tab === control)));
        if (state.id === 'handbook') renderArticles();
        else renderParts();
        break;
      case 'part-download': {
        const part = CAD.catalog.find(item => item.id === value);
        if (part) download(CAD.partStep(part), `${part.id}.step`, 'model/step');
        break;
      }
      case 'own-download': {
        const part = imported.find(item => item.id === value);
        if (part) download(part.file, part.name, 'model/step');
        break;
      }
      case 'own-delete': deletePart(value); break;
      case 'import': main.querySelector('#step-input').click(); break;
    }
  }

  function transfer(action) {
    if (!state.result) return;
    if (action === 'fit-transfer') {
      const {module:m,z1:z,z2:Z,angle:right,helix:beta=0,x1=0,x2=0,rpm:n}=state.input;
      write('meshfit',{m,z,Z,right,left:right,beta,x1,x2,n,center:state.result.center});
      location.hash='meshfit';
      announce('Геометрия передана. Задайте монтажное расстояние.');
      return;
    }
    if (action === 'life-transfer') {
      const [a,b] = state.result.gears || [];
      const patch = state.id === 'spectrum' ? {series:state.input.series} : {
        ref:state.input.ft*state.input.diameter/2000, ratio:state.input.ratio,
        h1:a.contact, f1:a.root, h2:b.contact, f2:b.root
      };
      write('gearlife', {...defaultInput(tools.gearlife), ...read('gearlife'), ...patch});
      location.hash = 'gearlife';
      announce(a ? 'Напряжения переданы. Проверьте спектр и кривые усталости.' : 'Спектр передан. Проверьте опорные напряжения и кривые усталости.');
      return;
    }
    if (action === 'sizing-transfer') {
      const index = Number(main.querySelector('#transfer-candidate').value) - 1;
      const candidate = state.result.candidates[index];
      if (!candidate) return;
      write('helical', candidate.input);
      location.hash = 'helical';
      announce('Выбранный вариант открыт в расчёте геометрии');
      return;
    }
    if (action === 'mesh-transfer') {
      const { contact, ft, fr, wheel } = state.result;
      if (contact < 1 || contact > 4 || ft <= 0) {
        announce('Для оценки волнистости задайте ненулевую нагрузку и торцовое перекрытие от 1 до 4');
        return;
      }
      write('mesherror', { ...defaultInput(tools.mesherror), ...read('mesherror'),
        ratio: contact, force: Math.hypot(ft, fr), radius: wheel.base });
      location.hash = 'mesherror';
      announce('Перекрытие и нагрузка переданы. Проверьте жёсткость и волнистость.');
      return;
    }
    if (action === 'spectrum-strength') {
      const tooth = { ...defaultInput(tools.tooth), ...read('tooth') };
      const diameter = parseField(tooth.diameter, { key: 'diameter' });
      const ft = 2000 * state.result.peak / diameter;
      if (!Number.isFinite(ft) || ft < 0.001 || ft > 1e9) {
        announce('Проверьте делительный диаметр в расчёте зубьев и пиковый момент');
        return;
      }
      write('tooth', { ...tooth, ft });
      location.hash = 'tooth';
      announce('Сила вычислена из пика момента по делительному диаметру шестерни');
      return;
    }
    if (action === 'pump-transfer') {
      const { density, viscosity, staticHead, rows } = state.input;
      write('pump', { ...defaultInput(tools.pump), ...read('pump'), density, staticHead,
        system: 'network', linkedNetwork: { viscosity, rows } });
      location.hash = 'pump';
      announce('Геометрия трубопроводов передана в расчёт насоса');
      return;
    }
    const selected = main.querySelector('#transfer-stage');
    const index = selected ? Number(selected.value) - 1 : -1;
    const stage = state.result.stages?.at(index);
    if (action === 'strength-transfer') {
      const ft = stage?.ft ?? state.result.ftReference ?? state.result.ft;
      if (ft <= 0) { announce('Для расчёта прочности задайте ненулевую нагрузку'); return; }
      const patch = { ft, ratio: stage?.ratio ?? state.result.ratio,
        diameter: stage?.d1 ?? state.result.pinion.radius * 2,
        module: stage ? state.input.rows[index].module : state.input.module };
      if (state.id === 'helical') patch.width = state.input.width;
      write('tooth', { ...defaultInput(tools.tooth), ...read('tooth'), ...patch });
      location.hash = 'tooth';
      announce('Геометрия и окружная сила переданы. Проверьте коэффициенты прочности.');
      return;
    }
    const shaft = { ...defaultInput(tools.shaft), ...read('shaft') };
    const span = parseField(shaft.span, tools.shaft.fields[0]);
    shaft.rows = [{ x: (span > 0 ? span : 180) / 2, fy: -stage.ft, fz: -stage.fr }];
    shaft.torque = stage.torqueOut;
    shaft.rpm = stage.nOut;
    write('shaft', shaft);
    location.hash = 'shaft';
    announce('Нагрузка приложена в середине вала. Уточните координату и знаки сил.');
  }

  function exportSpectrum() {
    if (!state.result || state.id !== 'spectrum') return;
    const { duty, cycleBins } = state.result;
    const rows = [
      ['вид', 'мин_Нм', 'макс_Нм', 'сек_при_T_плюс', 'сек_при_T_минус', 'обороты', 'циклы', 'реверсы', 'повреждение'],
      ...duty.map(v => ['рабочий', v.min, v.max, v.forwards, v.backwards, v.revolutions, '', '', '']),
      ...cycleBins.map(v => ['Rainflow', v.min, v.max, '', '', '', v.count, v.reversing, v.damage])
    ];
    download('\ufeff' + rows.map(row => row.map(value => String(value).replace('.', ',')).join(';')).join('\r\n'),
      'softneer-spectrum.csv', 'text/csv;charset=utf-8');
  }

  async function importSeries(file) {
    const current = state;
    try {
      if (file.size > 2 * 1024 * 1024) throw new Error('Размер CSV превышает 2 МБ.');
      const csv = await file.text();
      const points = spectrum.parseSeries(csv);
      if (current !== state) return;
      const key = state.tool.fileField;
      main.querySelector(`#field-${key}`).value = csv;
      state.raw[key] = csv;
      if (!state.example) write(state.id, state.raw);
      evaluate();
      announce(`Загружено отсчётов — ${points.length}`);
    } catch (error) {
      if (current === state) announce(error.message);
    }
  }

  main.addEventListener('click', event => {
    const control = event.target.closest('[data-action]');
    if (control) handleAction(control);
  });

  main.addEventListener('input', event => {
    const control = event.target;
    if(control.id==='system-select'){
      main.querySelector('[data-action=load-system]').disabled=!control.value;
    } else if (control.id === 'motion-angle') {
      stopMotion();
      setMotionAngle(Number(control.value));
    } else if (control.id === 'filter-input') {
      state.query = control.value;
      if (state.id === 'handbook') renderArticles();
      else renderParts();
    } else if (control.closest('#parameters') && control.name) {
      if (control.dataset.row !== undefined) state.raw.rows[Number(control.dataset.row)][control.name] = control.value;
      else state.raw[control.name] = control.value;
      if(state.id==='network' && (control.dataset.row!==undefined || ['input','output'].includes(control.name)))syncTemplate();
      if (!state.example) write(state.id, state.raw);
      evaluate();
    }
  });

  main.addEventListener('change', event => {
    if (event.target.id === 'series-file') {
      const file = event.target.files[0];
      event.target.value = '';
      if (file) importSeries(file);
    }
    if (event.target.id === 'step-input') {
      const files = [...event.target.files];
      event.target.value = '';
      if (files.length) importSteps(files);
    }
  });
  menuToggle.addEventListener('click', () => {
    menuToggle.setAttribute('aria-expanded', String(sidebar.classList.toggle('open')));
  });
  document.addEventListener('click', event => {
    if (sidebar.classList.contains('open') && !sidebar.contains(event.target) && !menuToggle.contains(event.target)) closeNav();
  });
  nav.addEventListener('click', event => {
    if (event.target.closest('a')) closeNav();
  });
  document.getElementById('global-search').addEventListener('click', openSearch);
  const projectMenu = document.getElementById('project-menu');
  const projectInput = document.getElementById('project-input');
  document.getElementById('project-open').addEventListener('click', () => {
    projectMenu.open = false;
    projectInput.click();
  });
  document.getElementById('project-save').addEventListener('click', () => {
    projectMenu.open = false;
    exportProject();
  });
  projectInput.addEventListener('change', () => {
    const file = projectInput.files[0];
    projectInput.value = '';
    if (file) importProject(file);
  });
  document.addEventListener('click', event => {
    if (projectMenu.open && !projectMenu.contains(event.target)) projectMenu.open = false;
  });
  document.getElementById('search-close').addEventListener('click', () => searchDialog.close());
  searchInput.addEventListener('input', renderSearch);
  searchInput.addEventListener('keydown', event => {
    if (event.key === 'Enter') searchDialog.querySelector('.search-hit')?.click();
  });
  searchDialog.addEventListener('click', event => {
    const target = event.target.closest('.search-hit');
    if (target) {
      searchDialog.close();
      if (target.hash === location.hash) route();
    }
  });
  document.addEventListener('keydown', event => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      openSearch();
    }
    if (event.key === 'Escape') closeNav();
  });
  window.addEventListener('hashchange', route);
  window.addEventListener('resize', () => {
    if (state.id === 'catalog') renderParts();
    else if (!('ResizeObserver' in window)) redrawPlot();
  });
  bench.init(main,read,write,exportProject,()=>state,text);
  route();
})();
