(function(root){
  'use strict';
  function gear(x,y,r,z,tint,angle) {
    const points=[];
    for(let i=0;i<z;i++){
      for (const [phase,dr] of [[-.5,-3],[-.32,-3],[-.16,2.7],[.16,2.7],[.32,-3]]) {
        const a=(i+phase)*Math.PI*2/z;
        points.push(`${((r+dr)*Math.cos(a)).toFixed(2)},${((r+dr)*Math.sin(a)).toFixed(2)}`);
      }
    }
    const cutouts=Array.from({length:6},(_,i)=>`<circle transform="rotate(${60*i})" cx="${.60*r}" r="${.145*r}"/>`).join('');
    return `<g transform="translate(${x} ${y}) rotate(${angle})" stroke="${tint}" fill="#122d46">
      <polygon points="${points.join(' ')}" fill="${tint}" fill-opacity=".09" stroke-width="1.25"/>
      <circle r="${r-6}" fill="none" opacity=".55"/>${r>29?cutouts:''}
      <circle r="${.33*r}"/><circle r="${.17*r}" fill="${tint}" fill-opacity=".3"/>
      <path d="M-6 0H6M0 -6V6" opacity=".8"/></g>`;
  }
  function gears(){
    return `<g stroke="#7296ac" fill="none"><path d="M34 70H259M80 9V130M152 9V130M240 9V130" stroke-dasharray="6 3 2 3"/>
      <path d="M80 113V134M83 129H149M152 124V134"/><path d="M83 127L80 129L83 131M149 127L152 129L149 131"/></g>
      ${gear(80,70,24,18,'#ffb96a',0)}${gear(152,70,48,36,'#80cef8',5)}${gear(240,70,40,30,'#70ddcf',0)}
      <g fill="#c6def2" font-size="9"><text x="49" y="33">z₁</text><text x="193" y="23">z₂</text><text x="110" y="125">a</text></g>`;
  }
  const shortcuts=[
    ['bearing','Подбор подшипника','bearing'],['shaft','Вал и опоры','ruler'],
    ['involuteSpline','Эвольвентные шлицы','spline'],['sizing','Подбор передачи','gear'],
    ['spectrum/cycle','Цикл нагружения','activity'],['motion','Кинематическая схема','branch']
  ];
  function markup({tools,mark,groups,text,tabButtons,guide,read}){
    const recent=read('recent');
    const history=Array.isArray(recent)?recent.filter(id=>Object.hasOwn(tools,id)):[];
    return `<div class="page guide-page">
      <div class="page-head"><h1>Инженерные расчёты</h1>
        <div class="guide-links"><a class="button" href="#handbook">${mark('book')} Справочник</a><a href="#catalog" class="button">${mark('cube')} Каталог STEP</a></div>
      </div>
      <div class="quick-desk">
        <a class="quick-assembly" href="#assembly">
          <div><small>Сборка привода</small><strong>Редуктор и КПП</strong><span>Открыть схему ${mark('chevron')}</span></div>
          <svg viewBox="0 0 300 142" aria-hidden="true">${gears()}</svg>
        </a>
        <div class="quick-parts">${shortcuts.map(([id,title,icon])=>`<a href="#${id}">${mark(icon)}${title}</a>`).join('')}</div>
      </div>
      <div class="eng-nav">${root.SoftneerStations.pages.filter(p=>p.route.includes('/')&&p.key!=='duty').map(p=>'<a href="#'+p.route+'">'+p.title+'</a>').join('')}</div>
      ${history.length?`<div class="recent"><strong>Недавние</strong>${history.map(id=>`<a href="#${id}">${text(tools[id].nav)}</a>`).join('')}</div>`:''}
      <div class="tool-browser"><div class="filterbar">
        ${tabButtons([['tools','Модули · '+Object.keys(tools).length],['all','Задачи · '+guide.list.length],['cases','Контрольные примеры · '+guide.cases.length]],'tools','guide-tab')}
        <input class="inline-search" id="guide-query" aria-label="Поиск по задачам" placeholder="Поиск по названию или коду">
        <select id="guide-group" class="button" aria-label="Группа расчётов"><option value="">Все разделы</option>${groups.slice(0,-1).map(([name])=>`<option>${text(name)}</option>`).join('')}</select>
      </div><p class="guide-caption" id="guide-caption"></p><div id="guide-list"></div></div></div>`;
  }
  function list({main,groups,tools,mark,text,matches,guide,state}){
    main.querySelector('#guide-caption').textContent='';
    const results=groups.flatMap(([label,ids])=>{
      if(state.category && label!==state.category)return [];
      const links=ids.filter(id=>Object.hasOwn(tools,id)).filter(id=>{
        const tool=tools[id];
        const codes=guide.list.filter(row=>row.ids.includes(id)).map(r=>r.code);
        return matches([label,tool.nav,tool.workspace,tool.name,tool.subtitle,...codes].join(' '),state.query);
      }).map(id=>`<a href="#${id}" title="${text(tools[id].workspace||tools[id].subtitle)}">${mark(tools[id].icon)}<span>${text(tools[id].nav)}</span>${mark('chevron')}</a>`).join('');
      return links?[`<section class="tool-group"><h2>${label==='Рабочее пространство'?'Сборки и узлы':text(label)}</h2><div>${links}</div></section>`]:[];
    });
    main.querySelector('#guide-list').innerHTML=results.join('')||'<p class="empty">Нет подходящих модулей. Проверьте раздел или измените запрос.</p>';
  }
  root.SoftneerStart={markup,list};
})(globalThis);
